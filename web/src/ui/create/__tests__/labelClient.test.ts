/**
 * Unit tests for the label client (create-label task 19.2) with a fake `fetch` and fake timers.
 * The full timeout and fallback test is task 19.5 (`labelTimeout.test.ts`).
 */
import { describe, expect, it } from 'vitest'
import { LABEL_REQUEST_TIMEOUT_MS, WAKE_TIMEOUT_MS, WAKING_UP_AFTER_MS } from '../config'
import {
  BUNDLE_ID_HEADER,
  checkHealth,
  requestLabel,
  Unreachable,
  UPLOAD_PART_NAME,
  type LabelClientTimers,
} from '../labelClient'

const SERVER = 'https://label.example.test'
const BITS = Uint8Array.from({ length: 64 }, (_, i) => (i % 3 === 0 ? 1 : 0))
const BITS_TEXT = Array.from(BITS, String).join('')

interface Call {
  url: string
  init: RequestInit
}

/** Fake timers that fire only when the test says so, and a fake fetch that records calls. */
function fakes(respond: (call: Call) => Promise<Response>) {
  const timers = new Map<number, { fn: () => void; ms: number }>()
  let next = 1
  const calls: Call[] = []
  let slow = 0
  const t: LabelClientTimers = {
    fetch: (url, init) => {
      const call = { url, init }
      calls.push(call)
      return respond(call)
    },
    setTimeout: (fn, ms) => {
      timers.set(next, { fn, ms })
      return next++
    },
    clearTimeout: (h) => {
      timers.delete(h as number)
    },
    onSlow: () => {
      slow++
    },
  }
  const fire = (ms: number) => {
    for (const [h, timer] of [...timers]) {
      if (timer.ms === ms) {
        timers.delete(h)
        timer.fn()
      }
    }
  }
  return { t, calls, fire, slowCount: () => slow, pending: () => timers.size }
}

/** A fetch that never answers until its signal aborts. */
function hang(call: Call): Promise<Response> {
  return new Promise((_, reject) => {
    call.init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
  })
}

async function reason(p: Promise<unknown>): Promise<string> {
  try {
    await p
  } catch (err) {
    expect(err).toBeInstanceOf(Unreachable)
    return (err as Unreachable).reason
  }
  throw new Error('expected Unreachable')
}

describe('requestLabel', () => {
  it('sends only bits and sample_id as FormData, no custom headers, mode cors', async () => {
    const png = new Uint8Array([137, 80, 78, 71])
    const f = fakes(async () => new Response(png, { status: 200, headers: { [BUNDLE_ID_HEADER]: '20261129-0c5d0ac' } }))
    const res = await requestLabel(SERVER + '/', BITS, 'sample-1', f.t)

    expect(f.calls).toHaveLength(1)
    const { url, init } = f.calls[0]
    expect(url).toBe(SERVER + '/label')
    expect(init.method).toBe('POST')
    expect(init.mode).toBe('cors')
    expect(init.headers).toBeUndefined()
    const form = init.body as FormData
    expect(form).toBeInstanceOf(FormData)
    expect([...form.keys()].sort()).toEqual(['bits', 'sample_id'])
    expect(form.get('bits')).toBe(BITS_TEXT)
    expect(form.get('sample_id')).toBe('sample-1')

    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.bundleId).toBe('20261129-0c5d0ac')
    expect(new Uint8Array(await res.png.arrayBuffer())).toEqual(png)
    expect(f.pending()).toBe(0)
  })

  it('sends bits and an artwork part, no sample_id, for an upload (task 27.2)', async () => {
    const art = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])], { type: 'image/png' })
    const f = fakes(async () => new Response(new Uint8Array([1]), { status: 200, headers: { [BUNDLE_ID_HEADER]: 'b' } }))
    const res = await requestLabel(SERVER, BITS, art, f.t)

    expect(res.ok).toBe(true)
    expect(f.calls).toHaveLength(1)
    const form = f.calls[0].init.body as FormData
    expect([...form.keys()].sort()).toEqual(['artwork', 'bits'])
    expect(form.has('sample_id')).toBe(false)
    expect(form.get('bits')).toBe(BITS_TEXT)
    const part = form.get('artwork') as File
    expect(part.name).toBe(UPLOAD_PART_NAME)
    expect(part.type).toBe('image/png')
    expect(new Uint8Array(await part.arrayBuffer())).toEqual(new Uint8Array(await art.arrayBuffer()))
  })

  it('returns the server message for a 4xx', async () => {
    const f = fakes(async () =>
      Response.json({ error: 'unknown Sample_ID nope', field: 'sample_id' }, { status: 404 }),
    )
    expect(await requestLabel(SERVER, BITS, 'nope', f.t)).toEqual({
      ok: false,
      status: 404,
      message: 'unknown Sample_ID nope',
    })
  })

  it('throws Unreachable server-error for a 5xx and for a 200 without the Bundle_ID', async () => {
    const f5 = fakes(async () => Response.json({ error: 'internal error' }, { status: 500 }))
    expect(await reason(requestLabel(SERVER, BITS, 'sample-1', f5.t))).toBe('server-error')
    const f200 = fakes(async () => new Response(new Uint8Array([1]), { status: 200 }))
    expect(await reason(requestLabel(SERVER, BITS, 'sample-1', f200.t))).toBe('server-error')
  })

  it('throws Unreachable network when fetch rejects', async () => {
    const f = fakes(async () => {
      throw new TypeError('Failed to fetch')
    })
    expect(await reason(requestLabel(SERVER, BITS, 'sample-1', f.t))).toBe('network')
  })

  it('aborts at LABEL_REQUEST_TIMEOUT_MS with reason timeout', async () => {
    const f = fakes(hang)
    const p = reason(requestLabel(SERVER, BITS, 'sample-1', f.t))
    f.fire(WAKE_TIMEOUT_MS)
    f.fire(LABEL_REQUEST_TIMEOUT_MS)
    expect(await p).toBe('timeout')
  })

  it('rejects bits that are not 64 values of 0 or 1 before any fetch', async () => {
    const f = fakes(hang)
    await expect(requestLabel(SERVER, new Uint8Array(63), 'sample-1', f.t)).rejects.toThrow(RangeError)
    await expect(requestLabel(SERVER, new Uint8Array(64).fill(2), 'sample-1', f.t)).rejects.toThrow(RangeError)
    expect(f.calls).toHaveLength(0)
  })
})

describe('checkHealth', () => {
  it('returns the parsed sample list', async () => {
    const f = fakes(async () =>
      Response.json({ status: 'ok', bundle_id: '20261129-0c5d0ac', samples: ['sample-1', 'sample_01'], uploads: false }),
    )
    expect(await checkHealth(SERVER, f.t)).toEqual({
      ok: true,
      bundleId: '20261129-0c5d0ac',
      samples: ['sample-1', 'sample_01'],
      uploads: false,
    })
    expect(f.calls[0].url).toBe(SERVER + '/health')
    expect(f.calls[0].init.method).toBe('GET')
    expect(f.calls[0].init.mode).toBe('cors')
    expect(f.slowCount()).toBe(0)
  })

  it('calls onSlow after WAKING_UP_AFTER_MS and aborts at WAKE_TIMEOUT_MS', async () => {
    const f = fakes(hang)
    const p = reason(checkHealth(SERVER, f.t))
    f.fire(WAKING_UP_AFTER_MS)
    expect(f.slowCount()).toBe(1)
    f.fire(WAKE_TIMEOUT_MS)
    expect(await p).toBe('timeout')
    expect(f.pending()).toBe(0)
  })

  it('throws Unreachable server-error for a malformed 200 body', async () => {
    const f = fakes(async () => Response.json({ status: 'ok', bundle_id: 'x' }))
    expect(await reason(checkHealth(SERVER, f.t))).toBe('server-error')
  })
})
