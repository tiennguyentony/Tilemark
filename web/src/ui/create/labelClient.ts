/**
 * Label client (create-label task 19.2, design "Label client"). The only module that calls the
 * Label_Server (Requirement 21.2). It sends the Message_Bits and the Sample_ID or the upload,
 * never the Product_Name (Requirement 15.7). `fetch` and the timers are injected so tests run in Node.
 *
 * - `checkHealth`: `GET /health`, aborted at `WAKE_TIMEOUT_MS`; `onSlow()` after
 *   `WAKING_UP_AFTER_MS` while still pending (20.1, 20.2, 20.3).
 * - `requestLabel`: `POST /label` with a `FormData` of `bits` (64 characters `0`/`1`) and
 *   `sample_id`, or `artwork` for an upload (task 27.1), no custom headers, `mode: 'cors'`,
 *   aborted at `LABEL_REQUEST_TIMEOUT_MS`.
 *
 * Both return `{ ok: true, … }` on 200, `{ ok: false, status, message }` on 4xx, and throw
 * `Unreachable` with reason `timeout`, `network` or `server-error` for a timeout, a network
 * error, a 5xx or a 200 that breaks the contract.
 */
import { LABEL_REQUEST_TIMEOUT_MS, WAKE_TIMEOUT_MS, WAKING_UP_AFTER_MS } from './config'

/** Message_Bits per label request; frozen at 64 (Requirement 23.1, the server checks it too). */
const MESSAGE_BITS = 64

/** Name of the response header that carries the Bundle_ID (exposed by the server's CORS). */
export const BUNDLE_ID_HEADER = 'X-Tilemark-Bundle-Id'

export type UnreachableReason = 'timeout' | 'network' | 'server-error'

/** The Label_Server could not be used: the Create_Screen offers the Pre_Made_Labels (20.3, 20.13). */
export class Unreachable extends Error {
  readonly reason: UnreachableReason
  constructor(reason: UnreachableReason, detail?: string) {
    super(detail === undefined ? `label server unreachable: ${reason}` : `label server unreachable: ${reason}: ${detail}`)
    this.name = 'Unreachable'
    this.reason = reason
  }
}

/** Injected `fetch` and timers; in the browser `globalThis.fetch`, `setTimeout`, `clearTimeout`. */
export interface LabelClientTimers {
  fetch(input: string, init: RequestInit): Promise<Response>
  setTimeout(fn: () => void, ms: number): unknown
  clearTimeout(handle: unknown): void
  /** Called once when the request is still pending after `WAKING_UP_AFTER_MS`. */
  onSlow?(): void
}

export interface ClientError {
  ok: false
  status: number
  message: string
}

export type HealthResponse =
  | { ok: true; bundleId: string; samples: string[]; uploads: boolean }
  | ClientError

export type LabelResponse = { ok: true; png: Blob; bundleId: string } | ClientError

/** The timers of this page: the global `fetch`, `setTimeout` and `clearTimeout`. */
export function browserTimers(onSlow?: () => void): LabelClientTimers {
  return {
    fetch: (input, init) => globalThis.fetch(input, init),
    setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
    clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
    onSlow,
  }
}

/** `GET <serverUrl>/health` (Requirement 20.1); the parsed sample list on success. */
export async function checkHealth(serverUrl: string, timers: LabelClientTimers): Promise<HealthResponse> {
  return send(serverUrl, '/health', { method: 'GET' }, WAKE_TIMEOUT_MS, timers, async (res) => {
    const body: unknown = await res.json().catch(() => undefined)
    if (!isRecord(body) || body.status !== 'ok' || typeof body.bundle_id !== 'string') {
      throw new Unreachable('server-error', 'health body is not { status: "ok", bundle_id, … }')
    }
    const samples = body.samples
    if (!Array.isArray(samples) || !samples.every((s) => typeof s === 'string')) {
      throw new Unreachable('server-error', 'health body has no sample list')
    }
    return { ok: true, bundleId: body.bundle_id, samples: [...samples], uploads: body.uploads === true }
  })
}

/**
 * The artwork of a Label_Request: a Sample_ID, or the bytes of an Uploaded_Artwork
 * (Delivery_Group 5, task 27.1).
 */
export type ArtworkChoice = string | Blob

/** File name sent with an upload part; the visitor's own file name is not sent. */
export const UPLOAD_PART_NAME = 'artwork'

/**
 * `POST <serverUrl>/label` with the Message_Bits and the artwork: `sample_id` for a Sample_ID,
 * or an `artwork` file part for an upload (Requirement 15.7: nothing else, in particular no
 * Product_Name and no file name). The PNG Blob is returned unchanged.
 */
export async function requestLabel(
  serverUrl: string,
  bits: Uint8Array,
  artwork: ArtworkChoice,
  timers: LabelClientTimers,
): Promise<LabelResponse> {
  const form = new FormData()
  form.append('bits', bitsText(bits))
  if (typeof artwork === 'string') form.append('sample_id', artwork)
  else form.append('artwork', artwork, UPLOAD_PART_NAME)
  return send(serverUrl, '/label', { method: 'POST', body: form }, LABEL_REQUEST_TIMEOUT_MS, timers, async (res) => {
    const bundleId = res.headers.get(BUNDLE_ID_HEADER)
    if (bundleId === null || bundleId === '') {
      throw new Unreachable('server-error', `200 without ${BUNDLE_ID_HEADER}`)
    }
    return { ok: true, png: await res.blob(), bundleId }
  })
}

/** 64 values 0 or 1 as the 64-character text the server expects. */
function bitsText(bits: Uint8Array): string {
  if (bits.length !== MESSAGE_BITS || !bits.every((b) => b === 0 || b === 1)) {
    throw new RangeError(`bits must be ${MESSAGE_BITS} values, each 0 or 1`)
  }
  return Array.from(bits, (b) => (b === 1 ? '1' : '0')).join('')
}

async function send<T extends { ok: true }>(
  serverUrl: string,
  path: string,
  init: RequestInit,
  timeoutMs: number,
  timers: LabelClientTimers,
  onOk: (res: Response) => Promise<T>,
): Promise<T | ClientError> {
  const controller = new AbortController()
  let timedOut = false
  const abortTimer = timers.setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)
  const onSlow = timers.onSlow
  const slowTimer = onSlow === undefined ? undefined : timers.setTimeout(onSlow, WAKING_UP_AFTER_MS)
  try {
    let res: Response
    try {
      // No custom headers: a simple CORS request, no preflight (design "CORS").
      res = await timers.fetch(serverUrl.replace(/\/+$/, '') + path, {
        ...init,
        mode: 'cors',
        credentials: 'omit',
        signal: controller.signal,
      })
    } catch (err) {
      throw new Unreachable(timedOut ? 'timeout' : 'network', errorText(err))
    }
    if (slowTimer !== undefined) timers.clearTimeout(slowTimer)
    try {
      if (res.status >= 400 && res.status < 500) {
        return { ok: false, status: res.status, message: await errorMessage(res) }
      }
      if (res.status !== 200) throw new Unreachable('server-error', `status ${res.status}`)
      return await onOk(res)
    } catch (err) {
      if (err instanceof Unreachable) throw err
      // The body failed to arrive: the abort fired while reading it, or the connection dropped.
      throw new Unreachable(timedOut ? 'timeout' : 'network', errorText(err))
    }
  } finally {
    timers.clearTimeout(abortTimer)
    if (slowTimer !== undefined) timers.clearTimeout(slowTimer)
  }
}

/** The server's JSON `{ "error", "field" }` message; `status <n>` when the body has none. */
async function errorMessage(res: Response): Promise<string> {
  const body: unknown = await res.json().catch(() => undefined)
  if (isRecord(body) && typeof body.error === 'string' && body.error.trim() !== '') return body.error
  return `status ${res.status}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}
