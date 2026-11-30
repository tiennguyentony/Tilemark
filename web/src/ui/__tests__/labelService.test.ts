// Label client against a mocked fetch (web-ui spec tasks 5.1 and 8, Requirements 4.3 to 4.5).
// The contract is the deployed /server Label_Server's: POST /label, synchronous image/png.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { decodeMessage, encodeMessage } from '../../codec/message'
import {
  bitsText,
  chooseService,
  cleanName,
  createLabelService,
  errorKindFor,
  LABEL_ERROR_COPY,
  LABEL_TIMEOUT_MS,
  LabelServiceError,
  SERVER_URL_ENV,
  type LabelServiceDeps,
} from '../labelService'
import { parseServerUrl } from '../create/config'
import { createMockLabelService, MOCK_DURATION_MS } from '../labelServiceMock'

const BASE = 'https://labels.example'
const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3])
const png = (headers: Record<string, string> = {}) =>
  new Response(PNG, { status: 200, headers: { 'content-type': 'image/png', 'x-tilemark-bundle-id': '20261129-0c5d0ac', ...headers } })
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const artwork = new Blob([PNG], { type: 'image/png' })

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>
function deps(handler: Handler, calls: Array<{ url: string; init?: RequestInit }> = [], id = 123456789): LabelServiceDeps {
  return {
    fetch: (url, init) => {
      calls.push({ url, init })
      return new Promise<Response>((res, rej) => {
        init?.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')))
        Promise.resolve()
          .then(() => handler(url, init))
          .then(res, rej)
      })
    },
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    pickId: () => id,
  }
}

describe('createLabelService (task 8)', () => {
  it('POSTs bits = encodeMessage(id) and the artwork to /label, and returns the PNG', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = []
    const make = createLabelService(BASE, deps(() => png(), calls, 987654321))
    const result = await make({ name: '  Oat   Bar ', artwork: { kind: 'upload', blob: artwork } }, () => {})

    expect(result.id).toBe(987654321)
    expect(result.name).toBe('Oat Bar')
    expect(result.bundleId).toBe('20261129-0c5d0ac')
    expect(new Uint8Array(await result.png.arrayBuffer())).toEqual(PNG)

    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe(`${BASE}/label`)
    expect(calls[0].init?.method).toBe('POST')
    expect(calls[0].init?.headers).toBeUndefined() // no custom headers: no CORS preflight
    const form = calls[0].init!.body as FormData
    const bits = form.get('bits') as string
    expect(bits).toBe(bitsText(encodeMessage(987654321)))
    expect(bits).toMatch(/^[01]{64}$/)
    expect(decodeMessage(Uint8Array.from(bits, (c) => (c === '1' ? 1 : 0)))?.id).toBe(987654321)
    expect(form.get('artwork')).toBeInstanceOf(Blob)
    expect(form.has('sample_id')).toBe(false)
    expect(form.has('name')).toBe(false) // the server never gets the product name
  })

  it('sends sample_id instead of artwork for a sample', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = []
    await createLabelService(BASE, deps(() => png(), calls))({ name: 'A', artwork: { kind: 'sample', sampleId: 'sample_01' } }, () => {})
    const form = calls[0].init!.body as FormData
    expect(form.get('sample_id')).toBe('sample_01')
    expect(form.has('artwork')).toBe(false)
  })

  it('picks an ID like /create/ when none is injected: not 0, not 1001 to 1003', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = []
    const d = deps(() => png(), calls)
    delete d.pickId
    const r = await createLabelService(BASE, d)({ name: 'A', artwork: { kind: 'upload', blob: artwork } }, () => {})
    expect(Number.isInteger(r.id)).toBe(true)
    expect([0, 1001, 1002, 1003]).not.toContain(r.id)
  })

  it('maps the JSON errors to plain messages with the technical line', async () => {
    const cases: Array<[number, Record<string, string>, string]> = [
      [400, { error: 'bits must be 64 characters, each 0 or 1', field: 'bits' }, 'invalid'],
      [400, { error: 'the artwork is smaller than 64 px', field: 'artwork' }, 'tooSmall'],
      [404, { error: 'unknown Sample_ID x', field: 'sample_id' }, 'unknownSample'],
      [413, { error: 'the artwork is larger than 10485760 bytes', field: 'artwork' }, 'tooLarge'],
      [415, { error: 'the artwork must be a PNG or JPEG image', field: 'artwork' }, 'notImage'],
      [500, { error: 'internal error' }, 'serverError'],
      [503, {}, 'unavailable'],
    ]
    for (const [status, body, kind] of cases) {
      const err = await createLabelService(BASE, deps(() => json(status, body)))({ name: 'A', artwork: { kind: 'upload', blob: artwork } }, () => {}).catch((e) => e)
      expect(err, `${status}`).toBeInstanceOf(LabelServiceError)
      expect(err.kind, `${status}`).toBe(kind)
      expect(err.message).toBe(LABEL_ERROR_COPY[kind as keyof typeof LABEL_ERROR_COPY])
      expect(err.technical).toContain(`POST /label: ${status}`)
      if (body.error) expect(err.technical).toContain(body.error)
    }
  })

  it('a network or CORS failure is "did not answer"; a 200 that is not a PNG is a contract error', async () => {
    const net = await createLabelService(BASE, deps(() => { throw new TypeError('Failed to fetch') }))({ name: 'A', artwork: { kind: 'upload', blob: artwork } }, () => {}).catch((e) => e)
    expect(net.kind).toBe('network')
    expect(net.technical).toContain('TypeError: Failed to fetch')
    const html = await createLabelService(BASE, deps(() => new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } })))({ name: 'A', artwork: { kind: 'upload', blob: artwork } }, () => {}).catch((e) => e)
    expect(html.kind).toBe('contract')
  })

  it('refuses an empty or too long name without calling the server', async () => {
    const calls: Array<{ url: string }> = []
    const make = createLabelService(BASE, deps(() => png(), calls))
    await expect(make({ name: '   ', artwork: { kind: 'upload', blob: artwork } }, () => {})).rejects.toMatchObject({ kind: 'invalid' })
    await expect(make({ name: 'x'.repeat(61), artwork: { kind: 'upload', blob: artwork } }, () => {})).rejects.toMatchObject({ kind: 'invalid' })
    expect(calls).toHaveLength(0)
  })

  it('errorKindFor covers the statuses', () => {
    expect(errorKindFor(400, undefined)).toBe('invalid')
    expect(errorKindFor(400, 'sample_id,artwork')).toBe('invalid')
    expect(errorKindFor(422, undefined)).toBe('invalid')
  })
})

describe('timeout', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('gives up after 60 s with "The label took too long. Try again"', async () => {
    const p = createLabelService(BASE, deps(() => new Promise<Response>(() => {})))({ name: 'A', artwork: { kind: 'upload', blob: artwork } }, () => {})
    const settled = p.catch((e) => e)
    await vi.advanceTimersByTimeAsync(LABEL_TIMEOUT_MS + 10)
    const err = await settled
    expect(err.kind).toBe('timeout')
    expect(err.message).toBe('The label took too long. Try again')
  })
})

describe('names and URLs', () => {
  it('cleanName trims and limits to 60 characters', () => {
    expect(cleanName('  a  b ')).toBe('a b')
    expect(cleanName('x'.repeat(60))).toHaveLength(60)
    expect(cleanName('x'.repeat(61))).toBeNull()
    expect(cleanName('')).toBeNull()
  })

  it('chooseService uses the same URL rules as /create/ (parseServerUrl)', () => {
    for (const raw of ['https://labels.example/', 'http://localhost:8080', 'http://labels.example', 'https://labels.example/?a=1', 'http://localhost', '']) {
      const base = parseServerUrl(raw)
      const choice = chooseService(raw, false)
      expect(choice.kind, raw).toBe(base === null ? 'notConfigured' : 'real')
      if (base !== null) expect(choice).toEqual({ kind: 'real', base })
    }
  })

  it('/make/ and /create/ read one env var, VITE_LABEL_SERVER_URL', () => {
    expect(SERVER_URL_ENV).toBe('VITE_LABEL_SERVER_URL')
    const make = readFileSync(resolve(import.meta.dirname, '../make.ts'), 'utf8')
    expect(make).toContain('import.meta.env.VITE_LABEL_SERVER_URL')
    const example = readFileSync(resolve(import.meta.dirname, '../../../.env.example'), 'utf8')
    expect(example).toMatch(/^VITE_LABEL_SERVER_URL=$/m)
    expect(example).not.toContain('VITE_LABEL_SERVICE_URL')
    expect(make).not.toContain('VITE_LABEL_SERVICE_URL')
    expect(chooseService('', false)).toEqual({ kind: 'notConfigured', technical: 'VITE_LABEL_SERVER_URL is empty' })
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

  it('does not import /create/ labelClient', () => {
    const src = readFileSync(resolve(import.meta.dirname, '../labelService.ts'), 'utf8')
    expect(src).not.toMatch(/from\s+['"][^'"]*labelClient['"]/)
  })
})

describe('mock label service', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('waits about 4 s with no progress and returns the artwork unmarked', async () => {
    const progress: number[] = []
    const make = createMockLabelService({ setTimeout: (fn, ms) => setTimeout(fn, ms) })
    const p = make({ name: 'Oat Bar', artwork: { kind: 'upload', blob: artwork } }, (f) => progress.push(f))
    await vi.advanceTimersByTimeAsync(MOCK_DURATION_MS + 10)
    const result = await p
    expect(progress).toEqual([])
    expect(result.png).toBe(artwork)
    expect(result.name).toBe('Oat Bar')
    expect(result.id).toBeGreaterThanOrEqual(1004)
  })
})
