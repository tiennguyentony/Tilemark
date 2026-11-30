/**
 * Label client for the Make a label page (web-ui spec tasks 5.1 and 8, Requirements 4.3 to 4.5).
 *
 * It talks to the deployed Label_Server in /server (create-label spec), the same service the
 * /create/ page uses, with the contract in server/app/main.py and server/app/request.py:
 *
 *   POST {base}/label   multipart/form-data, no custom headers (no CORS preflight)
 *     bits       64 characters 0/1: encodeMessage(id), the same as /create/
 *     sample_id  a Sample_ID from GET /health        } exactly one of the two
 *     artwork    a PNG or JPEG file (≤ 10 MiB)        }
 *   → 200 image/png (876 × 1144, 195.072 dpi), header X-Tilemark-Bundle-Id
 *   → 4xx/5xx JSON { error, field? }: 400 bad request, 404 unknown sample, 413 too large,
 *     415 not PNG/JPEG, 500 internal error
 *
 * The reply is synchronous (about 3 to 4 s warm), so there is no progress to report. The server
 * never gets the product name; the page keeps it. The product ID is chosen here, like /create/
 * does (random 32-bit, never 0 or a pre-made ID 1001 to 1003).
 *
 * This module does not import /create/'s labelClient.ts (create-label isolation rule); it shares
 * only the pure ID and bits helpers. `fetch` and the timers are injected so the tests run in Node.
 */
import { messageBitsFor, pickProductId } from './create/productId'

/** Abort the request after this long. A Cloud Run cold start adds a few seconds to the 3 to 4 s. */
export const LABEL_TIMEOUT_MS = 60_000
export const MAX_NAME_LENGTH = 60
export const BUNDLE_ID_HEADER = 'X-Tilemark-Bundle-Id'

export type ArtworkSource =
  | { readonly kind: 'sample'; readonly sampleId: string }
  | { readonly kind: 'upload'; readonly blob: Blob }

export interface LabelRequest {
  /** Kept by the page for the result and the scan link; never sent to the server. */
  readonly name: string
  readonly artwork: ArtworkSource
}

export interface LabelResult {
  readonly id: number
  readonly name: string
  /** The marked label PNG as the server sent it. */
  readonly png: Blob
  readonly bundleId: string
}

export type LabelErrorKind =
  | 'invalid'
  | 'tooSmall'
  | 'unknownSample'
  | 'tooLarge'
  | 'notImage'
  | 'serverError'
  | 'unavailable'
  | 'network'
  | 'contract'
  | 'timeout'
  | 'notConfigured'

/** Plain copy per failure (present tense, no trailing period). */
export const LABEL_ERROR_COPY: Readonly<Record<LabelErrorKind, string>> = Object.freeze({
  invalid: 'The label service did not accept the request. Reload and try again',
  tooSmall: 'The artwork is too small. Use an image at least 64 px on each side',
  unknownSample: 'That artwork is not on the label service. Choose another',
  tooLarge: 'The artwork is too large. Use a file under 10 MB',
  notImage: 'The artwork must be a PNG or JPG image',
  serverError: 'The label service had a problem making this label. Try again',
  unavailable: 'The label service is not available right now. Try again',
  network: 'The label service did not answer. Check the connection and try again',
  contract: 'The label service sent an answer this page does not understand. Try again',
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
/** `onProgress` is called only by services that report progress (the dev mock). */
export type MakeLabel = (request: LabelRequest, onProgress: OnLabelProgress) => Promise<LabelResult>

export interface LabelServiceDeps {
  fetch(input: string, init?: RequestInit): Promise<Response>
  setTimeout(fn: () => void, ms: number): unknown
  clearTimeout(handle: unknown): void
  /** A product ID for a new label; default `pickProductId` (as /create/). */
  pickId?(): number
}

export function browserDeps(): LabelServiceDeps {
  return {
    fetch: (input, init) => globalThis.fetch(input, init),
    setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
    clearTimeout: (h) => globalThis.clearTimeout(h as ReturnType<typeof setTimeout>),
  }
}

/** The name kept for the label: trimmed, single spaces, 1 to 60 characters; null when not valid. */
export function cleanName(name: string): string | null {
  const t = name.trim().replace(/\s+/g, ' ')
  return t.length >= 1 && [...t].length <= MAX_NAME_LENGTH ? t : null
}

/** 64 values 0/1 as the text the server expects. */
export function bitsText(bits: Uint8Array): string {
  return Array.from(bits, (b) => (b === 1 ? '1' : '0')).join('')
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function errText(e: unknown): string {
  return e instanceof Error ? `${e.name}: ${e.message}` : String(e)
}

/** The error kind for a non-200 reply and its JSON `{ error, field }` body. */
export function errorKindFor(status: number, field: string | undefined): LabelErrorKind {
  if (status === 400) return field === 'artwork' ? 'tooSmall' : 'invalid'
  if (status === 404) return 'unknownSample'
  if (status === 413) return 'tooLarge'
  if (status === 415) return 'notImage'
  if (status === 500) return 'serverError'
  if (status >= 500) return 'unavailable'
  return 'invalid'
}

/** The client for one base URL (no trailing slash). */
export function createLabelService(base: string, deps: LabelServiceDeps = browserDeps()): MakeLabel {
  return async (request) => {
    const name = cleanName(request.name)
    if (name === null) throw new LabelServiceError('invalid', `name must be 1 to ${MAX_NAME_LENGTH} characters`)
    const id = (deps.pickId ?? pickProductId)()

    const form = new FormData()
    form.append('bits', bitsText(messageBitsFor(id)))
    if (request.artwork.kind === 'sample') form.append('sample_id', request.artwork.sampleId)
    else form.append('artwork', request.artwork.blob, 'artwork') // the visitor's file name is not sent

    const controller = new AbortController()
    let timedOut = false
    const timer = deps.setTimeout(() => {
      timedOut = true
      controller.abort()
    }, LABEL_TIMEOUT_MS)
    try {
      let res: Response
      try {
        res = await deps.fetch(`${base}/label`, {
          method: 'POST',
          body: form,
          mode: 'cors',
          credentials: 'omit',
          signal: controller.signal,
        })
      } catch (e) {
        if (timedOut) throw new LabelServiceError('timeout', `no reply after ${LABEL_TIMEOUT_MS / 1000} s`)
        // A CORS refusal looks like this too: the browser hides the reply.
        throw new LabelServiceError('network', `POST ${base}/label: ${errText(e)}`)
      }

      if (res.status !== 200) {
        const body: unknown = await res.json().catch(() => undefined)
        const message = isRecord(body) && typeof body.error === 'string' ? body.error : 'no error message'
        const field = isRecord(body) && typeof body.field === 'string' ? body.field : undefined
        throw new LabelServiceError(
          errorKindFor(res.status, field),
          `POST /label: ${res.status} ${message}${field ? ` (field ${field})` : ''}`,
        )
      }

      const type = res.headers.get('content-type') ?? ''
      if (!type.startsWith('image/png')) throw new LabelServiceError('contract', `POST /label: 200 with ${type || 'no content type'}`)
      let png: Blob
      try {
        png = await res.blob()
      } catch (e) {
        if (timedOut) throw new LabelServiceError('timeout', `no reply after ${LABEL_TIMEOUT_MS / 1000} s`)
        throw new LabelServiceError('network', `POST /label: the image did not arrive: ${errText(e)}`)
      }
      if (png.size === 0) throw new LabelServiceError('contract', 'POST /label: 200 with an empty body')
      return { id, name, png, bundleId: res.headers.get(BUNDLE_ID_HEADER) ?? '' }
    } finally {
      deps.clearTimeout(timer)
    }
  }
}

// ---------------------------------------------------------------------------
// Which service this build uses
// ---------------------------------------------------------------------------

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

export type ServiceChoice =
  | { readonly kind: 'real'; readonly base: string }
  /** Dev only: the URL is empty and the page runs under `vite` (npm run dev). */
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
