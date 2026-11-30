// Download progress (web-ui spec task 2.5, Requirement 3.5).
import { describe, expect, it } from 'vitest'
import { contentLength, fetchWithProgress, progressFraction, readWithProgress, type DownloadProgress } from '../progress'

function chunkedResponse(chunks: number[], headers: Record<string, string> = {}): Response {
  let i = 0
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (i < chunks.length) controller.enqueue(new Uint8Array(chunks[i++]).fill(7))
      else controller.close()
    },
  })
  return new Response(stream, { headers })
}

describe('readWithProgress', () => {
  it('reports bytes received against Content-Length after each chunk', async () => {
    const seen: DownloadProgress[] = []
    const bytes = await readWithProgress(chunkedResponse([3, 4, 3], { 'content-length': '10' }), (p) => seen.push(p))
    expect(bytes).toEqual(new Uint8Array(10).fill(7))
    expect(seen).toEqual([
      { received: 0, total: 10 },
      { received: 3, total: 10 },
      { received: 7, total: 10 },
      { received: 10, total: 10 },
    ])
    expect(seen.map(progressFraction)).toEqual([0, 0.3, 0.7, 1])
  })

  it('has a null total and no fraction without Content-Length', async () => {
    const seen: DownloadProgress[] = []
    await readWithProgress(chunkedResponse([5]), (p) => seen.push(p))
    expect(seen.at(-1)).toEqual({ received: 5, total: null })
    expect(progressFraction(seen.at(-1)!)).toBeNull()
  })

  it('clamps the fraction when the body is longer than Content-Length', () => {
    expect(progressFraction({ received: 12, total: 10 })).toBe(1)
  })
})

describe('contentLength', () => {
  it('accepts a positive integer only', () => {
    expect(contentLength(new Headers({ 'content-length': '8324600' }))).toBe(8324600)
    expect(contentLength(new Headers({ 'content-length': '0' }))).toBeNull()
    expect(contentLength(new Headers({ 'content-length': 'abc' }))).toBeNull()
    expect(contentLength(new Headers())).toBeNull()
  })
})

describe('fetchWithProgress', () => {
  it('throws on a non-2xx status', async () => {
    const fetchFn = async () => new Response('nope', { status: 404, statusText: 'Not Found' })
    await expect(fetchWithProgress('x/reader.onnx', () => {}, fetchFn)).rejects.toThrow('GET x/reader.onnx failed with 404 Not Found')
  })
})
