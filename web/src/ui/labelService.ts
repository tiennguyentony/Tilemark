/**
 * Label service client (web-ui spec task 5.1, Requirements 4.3 to 4.5).
 * Contract: .kiro/specs/web-ui/design.md "Label service (Cloud Run)" (proposed, not yet
 * confirmed with the service):
 *
 *   POST {base}/labels   multipart: name (1–60 characters), artwork (PNG or JPEG)  → 202 { jobId }
 *   GET  {base}/labels/{jobId} → 200 { status: "running", progress }
 *                               | { status: "done", id, name, markedUrl, originalUrl }
 *                               | { status: "failed", error }
 *
 * The client polls every 500 ms and gives up 60 s after the POST. `fetch`, the timers and the
 * clock are injected so the tests run in Node. If the real service differs, change this file,
 * not the page.
 *
 * This is not the create-label Label_Server client (web/src/ui/create/labelClient.ts), which
 * talks to /server with a different contract (POST /label with Message_Bits).
 */

export const POLL_INTERVAL_MS = 500
export const LABEL_TIMEOUT_MS = 60_000
export const MAX_NAME_LENGTH = 60

export interface LabelRequest {
  readonly name: string
  /** A PNG or JPEG file: an upload, or a preset fetched as its own PNG. */
  readonly artwork: Blob
}

export interface LabelResult {
  readonly id: number
  readonly name: string
  readonly markedUrl: string
  readonly originalUrl: string
}

export type LabelErrorKind = 'invalid' | 'network' | 'contract' | 'failed' | 'timeout' | 'notConfigured'

/** Plain copy per failure (no trailing period, present tense). */
export const LABEL_ERROR_COPY: Readonly<Record<LabelErrorKind, string>> = Object.freeze({
  invalid: 'The label service did not accept this. Check the name and the artwork',
  network: 'The label service did not answer. Try again',
  contract: 'The label service sent an answer this page does not understand. Try again',
  failed: 'The label could not be made. Try again',
  timeout: 'The label took too long. Try again',
  notConfigured: 'Label service not configured',
})

export class LabelServiceError extends Error {
  readonly kind: LabelErrorKind
  /** The technical line, shown muted in mono. */
  readonly technical: string
  constructor(kind: LabelErrorKind, technical: string) {
    super(LABEL_ERROR_COPY[kind])
    this.name = 'LabelServiceError'
    this.kind = kind
    this.technical = technical
  }
}

export type OnLabelProgress = (fraction: number) => void
export type MakeLabel = (request: LabelRequest, onProgress: OnLabelProgress) => Promise<LabelResult>

export interface LabelServiceDeps {
  fetch(input: string, init?: RequestInit): Promise<Response>
  setTimeout(fn: () => void, ms: number): unknown
  clearTimeout(handle: unknown): void
  now(): number
}

export function browserDeps(): LabelServiceDeps {
  return {
    fetch: (input, init) => globalThis.fetch(input, init),
    setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
    clearTimeout: (h) => globalThis.clearTimeout(h as ReturnType<typeof setTimeout>),
    now: () => Date.now(),
  }
}

/**
 * The base URL: `https://…`, or `http://localhost:<port>` for development. Returned without a
 * trailing slash; null when empty or not accepted.
 */
export function parseServiceUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.trim() === '') return null
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    return null
  }
  if (url.username || url.password || url.search || url.hash) return null
  const https = url.protocol === 'https:' && url.hostname !== ''
  const local = url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1')
  if (!https && !local) return null
  return url.href.replace(/\/+$/, '')
}

/** The name the service gets: trimmed, 1 to 60 characters; null when not valid. */
export function cleanName(name: string): string | null {
  const t = name.trim().replace(/\s+/g, ' ')
  return t.length >= 1 && [...t].length <= MAX_NAME_LENGTH ? t : null
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function errText(e: unknown): string {
  return e instanceof Error ? `${e.name}: ${e.message}` : String(e)
}

/** The client for one base URL. */
export function createLabelService(base: string, deps: LabelServiceDeps = browserDeps()): MakeLabel {
  return async (request, onProgress) => {
    const name = cleanName(request.name)
    if (name === null) throw new LabelServiceError('invalid', `name must be 1 to ${MAX_NAME_LENGTH} characters`)
    const started = deps.now()
    const deadline = started + LABEL_TIMEOUT_MS
    const controller = new AbortController()
    let timedOut = false
    const timer = deps.setTimeout(() => {
      timedOut = true
      controller.abort()
    }, LABEL_TIMEOUT_MS)

    const call = async (url: string, init: RequestInit): Promise<Response> => {
      try {
        return await deps.fetch(url, { ...init, mode: 'cors', credentials: 'omit', signal: controller.signal })
      } catch (e) {
        if (timedOut) throw new LabelServiceError('timeout', `no result after ${LABEL_TIMEOUT_MS / 1000} s`)
        throw new LabelServiceError('network', errText(e))
      }
    }
    const json = async (res: Response, what: string): Promise<Record<string, unknown>> => {
      const body: unknown = await res.json().catch(() => undefined)
      if (!isRecord(body)) throw new LabelServiceError('contract', `${what}: ${res.status} without a JSON object`)
      return body
    }

    try {
      const form = new FormData()
      form.append('name', name)
      form.append('artwork', request.artwork, request.artwork.type === 'image/jpeg' ? 'artwork.jpg' : 'artwork.png')
      const posted = await call(`${base}/labels`, { method: 'POST', body: form })
      if (posted.status >= 400 && posted.status < 500) {
        const body: unknown = await posted.json().catch(() => undefined)
        const msg = isRecord(body) && typeof body.error === 'string' ? body.error : `status ${posted.status}`
        throw new LabelServiceError('invalid', `POST /labels: ${msg}`)
      }
      if (posted.status !== 202 && posted.status !== 200) {
        throw new LabelServiceError('failed', `POST /labels: status ${posted.status}`)
      }
      const job = await json(posted, 'POST /labels')
      if (typeof job.jobId !== 'string' || job.jobId === '') throw new LabelServiceError('contract', 'POST /labels: no jobId')
      const jobUrl = `${base}/labels/${encodeURIComponent(job.jobId)}`
      onProgress(0)

      for (;;) {
        await new Promise<void>((resolve) => deps.setTimeout(resolve, POLL_INTERVAL_MS))
        if (timedOut || deps.now() >= deadline) {
          throw new LabelServiceError('timeout', `no result after ${LABEL_TIMEOUT_MS / 1000} s`)
        }
        const res = await call(jobUrl, { method: 'GET' })
        if (res.status !== 200) throw new LabelServiceError('failed', `GET /labels/${job.jobId}: status ${res.status}`)
        const body = await json(res, `GET /labels/${job.jobId}`)
        if (body.status === 'running') {
          const p = typeof body.progress === 'number' && Number.isFinite(body.progress) ? body.progress : 0
          onProgress(Math.min(1, Math.max(0, p)))
          continue
        }
        if (body.status === 'failed') {
          throw new LabelServiceError('failed', typeof body.error === 'string' ? body.error : 'status failed')
        }
        if (body.status === 'done') {
          const { id, markedUrl, originalUrl } = body
          if (!Number.isSafeInteger(id) || (id as number) <= 0 || typeof markedUrl !== 'string' || typeof originalUrl !== 'string') {
            throw new LabelServiceError('contract', 'done without id, markedUrl or originalUrl')
          }
          onProgress(1)
          return {
            id: id as number,
            name: typeof body.name === 'string' && body.name !== '' ? body.name : name,
            markedUrl: new URL(markedUrl, `${base}/`).href,
            originalUrl: new URL(originalUrl, `${base}/`).href,
          }
        }
        throw new LabelServiceError('contract', `unknown status ${JSON.stringify(body.status)}`)
      }
    } finally {
      deps.clearTimeout(timer)
    }
  }
}

// ---------------------------------------------------------------------------
// Which service this build uses
// ---------------------------------------------------------------------------

export type ServiceChoice =
  | { readonly kind: 'real'; readonly base: string }
  /** Dev only: VITE_LABEL_SERVICE_URL is empty and the page runs under `vite` (npm run dev). */
  | { readonly kind: 'mock' }
  | { readonly kind: 'notConfigured'; readonly technical: string }

export function chooseService(rawUrl: unknown, dev: boolean): ServiceChoice {
  const base = parseServiceUrl(rawUrl)
  if (base !== null) return { kind: 'real', base }
  const empty = typeof rawUrl !== 'string' || rawUrl.trim() === ''
  if (empty && dev) return { kind: 'mock' }
  return {
    kind: 'notConfigured',
    technical: empty ? 'VITE_LABEL_SERVICE_URL is empty' : 'VITE_LABEL_SERVICE_URL must be https:// or http://localhost:<port>',
  }
}
