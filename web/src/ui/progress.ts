/**
 * Download progress from a fetch response body (web-ui spec task 2.5, Requirement 3.5).
 *
 * Reads the body chunk by chunk and reports the bytes received against `Content-Length`.
 * Real progress only (A-Handoff "Progress bar"): when the length is unknown, `total` is null
 * and the caller shows the status line without a bar. Pure apart from the injected `fetch`.
 */

export interface DownloadProgress {
  readonly received: number
  /** `Content-Length` in bytes, or null when the server sent none. */
  readonly total: number | null
}

export type OnProgress = (progress: DownloadProgress) => void

/** The fraction 0..1 for a progress bar, or null when there is no total. */
export function progressFraction({ received, total }: DownloadProgress): number | null {
  if (total === null || !(total > 0)) return null
  return Math.min(1, Math.max(0, received / total))
}

/** `Content-Length` as a positive integer, or null. */
export function contentLength(headers: Headers): number | null {
  const raw = headers.get('content-length')
  if (raw === null) return null
  const n = Number(raw.trim())
  return Number.isSafeInteger(n) && n > 0 ? n : null
}

/**
 * Read `response`'s body to the end, calling `onProgress` once at the start and after each chunk.
 * A body sent with a content encoding can be longer than its `Content-Length`; the fraction is
 * clamped to 1 then.
 */
export async function readWithProgress(response: Response, onProgress: OnProgress): Promise<Uint8Array> {
  const total = contentLength(response.headers)
  onProgress({ received: 0, total })
  const body = response.body
  if (!body) {
    const bytes = new Uint8Array(await response.arrayBuffer())
    onProgress({ received: bytes.byteLength, total })
    return bytes
  }
  const reader = body.getReader()
  const chunks: Uint8Array[] = []
  let received = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    received += value.byteLength
    onProgress({ received, total })
  }
  const out = new Uint8Array(received)
  let offset = 0
  for (const c of chunks) {
    out.set(c, offset)
    offset += c.byteLength
  }
  return out
}

/** `GET url` and read the body with progress; throws on a non-2xx status. */
export async function fetchWithProgress(
  url: string,
  onProgress: OnProgress,
  fetchFn: (input: string) => Promise<Response> = (input) => globalThis.fetch(input),
): Promise<Uint8Array> {
  const res = await fetchFn(url)
  if (!res.ok) throw new Error(`GET ${url} failed with ${res.status} ${res.statusText}`.trim())
  return readWithProgress(res, onProgress)
}
