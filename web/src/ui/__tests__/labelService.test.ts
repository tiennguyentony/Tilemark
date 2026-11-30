// Label service client against a mocked fetch (web-ui spec task 5.1, Requirements 4.3 to 4.5).
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  chooseService,
  cleanName,
  createLabelService,
  LABEL_TIMEOUT_MS,
  LabelServiceError,
  parseServiceUrl,
  POLL_INTERVAL_MS,
  type LabelServiceDeps,
} from '../labelService'
import { createMockLabelService, MOCK_DURATION_MS } from '../labelServiceMock'

const BASE = 'https://labels.example'
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const artwork = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' })

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>
function deps(handler: Handler, calls: Array<{ url: string; init?: RequestInit }> = []): LabelServiceDeps {
  return {
    fetch: async (url, init) => {
      calls.push({ url, init })
      if (init?.signal?.aborted) throw new DOMException('aborted', 'AbortError')
      return new Promise<Response>((resolveRes, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
        Promise.resolve(handler(url, init)).then(resolveRes, reject)
      })
    },
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    now: () => Date.now(),
  }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

/** Run `promise` while moving the fake clock forward until it settles. */
async function settle<T>(promise: Promise<T>, maxMs = LABEL_TIMEOUT_MS + 5000): Promise<T> {
  let done = false
  const p = promise.finally(() => (done = true))
  p.catch(() => {})
  for (let t = 0; t < maxMs && !done; t += POLL_INTERVAL_MS) await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS)
  return p
}

describe('createLabelService', () => {
  it('posts name and artwork, polls every 500 ms, reports progress and returns the label', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = []
    let polls = 0
    const make = createLabelService(BASE, deps((_url, init) => {
      if (init?.method === 'POST') return json(202, { jobId: 'abc 123' })
      polls++
      if (polls < 3) return json(200, { status: 'running', progress: polls * 0.3 })
      return json(200, { status: 'done', id: 1004, name: 'Oat Bar', markedUrl: 'https://cdn.example/m.png', originalUrl: '/o.png' })
    }, calls))
    const progress: number[] = []
    const result = await settle(make({ name: '  Oat   Bar ', artwork }, (p) => progress.push(p)))

    expect(result).toEqual({ id: 1004, name: 'Oat Bar', markedUrl: 'https://cdn.example/m.png', originalUrl: `${BASE}/o.png` })
    expect(progress).toEqual([0, 0.3, 0.6, 1])
    expect(calls[0].url).toBe(`${BASE}/labels`)
    const form = calls[0].init!.body as FormData
    expect(form.get('name')).toBe('Oat Bar')
    expect(form.get('artwork')).toBeInstanceOf(Blob)
    expect(calls.slice(1).map((c) => c.url)).toEqual(Array(3).fill(`${BASE}/labels/abc%20123`))
  })

  it('a failed job throws "failed" with the service message', async () => {
    const make = createLabelService(BASE, deps((_u, init) =>
      init?.method === 'POST' ? json(202, { jobId: 'j' }) : json(200, { status: 'failed', error: 'artwork too small' })))
    const err = await settle(make({ name: 'A', artwork }, () => {})).catch((e) => e)
    expect(err).toBeInstanceOf(LabelServiceError)
    expect(err.kind).toBe('failed')
    expect(err.message).toBe('The label could not be made. Try again')
    expect(err.technical).toBe('artwork too small')
  })

  it('gives up after 60 s with "The label took too long. Try again"', async () => {
    const make = createLabelService(BASE, deps((_u, init) =>
      init?.method === 'POST' ? json(202, { jobId: 'j' }) : json(200, { status: 'running', progress: 0.5 })))
    const err = await settle(make({ name: 'A', artwork }, () => {})).catch((e) => e)
    expect(err.kind).toBe('timeout')
    expect(err.message).toBe('The label took too long. Try again')
  })

  it('times out a request that never answers (cold start that hangs)', async () => {
    const make = createLabelService(BASE, deps(() => new Promise<Response>(() => {})))
    const err = await settle(make({ name: 'A', artwork }, () => {})).catch((e) => e)
    expect(err.kind).toBe('timeout')
  })

  it('maps network errors, 4xx, 5xx and broken answers', async () => {
    const cases: Array<[Handler, string]> = [
      [() => { throw new TypeError('Failed to fetch') }, 'network'],
      [() => json(400, { error: 'name too long' }), 'invalid'],
      [() => json(503, {}), 'failed'],
      [() => json(202, { nope: 1 }), 'contract'],
      [(_u, init) => (init?.method === 'POST' ? json(202, { jobId: 'j' }) : json(200, { status: 'done', id: 'x' })), 'contract'],
      [(_u, init) => (init?.method === 'POST' ? json(202, { jobId: 'j' }) : json(200, { status: 'weird' })), 'contract'],
    ]
    for (const [handler, kind] of cases) {
      const err = await settle(createLabelService(BASE, deps(handler))({ name: 'A', artwork }, () => {})).catch((e) => e)
      expect(err.kind, kind).toBe(kind)
      expect(err.technical.length).toBeGreaterThan(0)
    }
  })

  it('refuses an empty or too long name without calling the service', async () => {
    const calls: Array<{ url: string }> = []
    const make = createLabelService(BASE, deps(() => json(202, { jobId: 'j' }), calls))
    await expect(make({ name: '   ', artwork }, () => {})).rejects.toMatchObject({ kind: 'invalid' })
    await expect(make({ name: 'x'.repeat(61), artwork }, () => {})).rejects.toMatchObject({ kind: 'invalid' })
    expect(calls).toHaveLength(0)
  })
})

describe('names and URLs', () => {
  it('cleanName trims and limits to 60 characters', () => {
    expect(cleanName('  a  b ')).toBe('a b')
    expect(cleanName('x'.repeat(60))).toHaveLength(60)
    expect(cleanName('x'.repeat(61))).toBeNull()
    expect(cleanName('')).toBeNull()
  })

  it('parseServiceUrl accepts https and localhost only', () => {
    expect(parseServiceUrl('https://labels.example/')).toBe('https://labels.example')
    expect(parseServiceUrl('http://localhost:8080')).toBe('http://localhost:8080')
    expect(parseServiceUrl('http://labels.example')).toBeNull()
    expect(parseServiceUrl('https://labels.example/?a=1')).toBeNull()
    expect(parseServiceUrl('')).toBeNull()
  })
})

describe('chooseService', () => {
  it('uses the real service when the URL is set, in dev and production', () => {
    expect(chooseService('https://labels.example', true)).toEqual({ kind: 'real', base: 'https://labels.example' })
    expect(chooseService('https://labels.example', false)).toEqual({ kind: 'real', base: 'https://labels.example' })
  })

  it('uses the mock only in dev with an empty URL', () => {
    expect(chooseService('', true)).toEqual({ kind: 'mock' })
    expect(chooseService(undefined, true)).toEqual({ kind: 'mock' })
  })

  it('never uses the mock in production: "Label service not configured"', () => {
    expect(chooseService('', false)).toMatchObject({ kind: 'notConfigured' })
    expect(chooseService('http://bad.example', true)).toMatchObject({ kind: 'notConfigured' })
  })

  it('make.ts loads the mock only behind import.meta.env.DEV', () => {
    const src = readFileSync(resolve(import.meta.dirname, '../make.ts'), 'utf8')
    expect(src).not.toMatch(/^import[^\n]*labelServiceMock/m)
    expect(src).toMatch(/if \(import\.meta\.env\.DEV[^)]*\)[\s\S]{0,200}import\('\.\/labelServiceMock'\)/)
  })
})

describe('mock label service', () => {
  it('reports progress over about 4 s and returns the artwork as the label', async () => {
    const progress: number[] = []
    const make = createMockLabelService({ setTimeout: (fn, ms) => setTimeout(fn, ms), createObjectURL: () => 'blob:mock' })
    const p = make({ name: 'Oat Bar', artwork }, (f) => progress.push(f))
    await vi.advanceTimersByTimeAsync(MOCK_DURATION_MS - 300)
    expect(progress.at(-1)).toBeLessThan(1)
    await vi.advanceTimersByTimeAsync(400)
    const result = await p
    expect(progress.at(-1)).toBe(1)
    expect(result.markedUrl).toBe('blob:mock')
    expect(result.name).toBe('Oat Bar')
    expect(result.id).toBeGreaterThanOrEqual(1004)
  })
})
