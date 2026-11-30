// create-label task 19.5 (Decision 4, Requirements 20.2, 20.3, 20.8, 20.11, 20.12, 20.13):
// label-request and health-request timeouts and the Pre_Made_Labels fallback, with Vitest fake
// timers driving the page's real timers (`browserTimers`) and a fake `fetch`.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RunReader } from '../../../reader/types'
import { loadContract } from '../../../reader/__tests__/fixtures'
import {
  LABEL_REQUEST_TIMEOUT_MS,
  LABEL_TIME_MS,
  MAX_CREATE_ATTEMPTS,
  PRE_MADE_IDS,
  WAKE_TIMEOUT_MS,
  WAKING_UP_AFTER_MS,
} from '../config'
import { runCreate, type CreateDeps, type CreateOutcome } from '../createFlow'
import { offeredPreMadeIds, stateFromCreate, stateFromHealth } from '../createScreenState'
import { createHealthGate, makingLabelText, type HealthGate, type PendingStatus } from '../healthGate'
import {
  browserTimers,
  checkHealth,
  requestLabel,
  Unreachable,
  type HealthResponse,
  type LabelClientTimers,
} from '../labelClient'

const SERVER = 'https://label.example.test'
const contract = loadContract()

/** One fetch call the test answers by hand; a hung call rejects when its signal aborts. */
interface PendingFetch {
  url: string
  signal: AbortSignal
  resolve(res: Response): void
  reject(err: unknown): void
}

/** A fake `fetch` that never answers on its own, plus the page's real (here faked) timers. */
function fakeServer(onSlow?: () => void) {
  const calls: PendingFetch[] = []
  const timers: LabelClientTimers = {
    ...browserTimers(onSlow),
    fetch: (url, init) =>
      new Promise<Response>((resolve, reject) => {
        const signal = init.signal as AbortSignal
        signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
        calls.push({ url, signal, resolve, reject })
      }),
  }
  return { timers, calls }
}

/** runCreate deps that send through `requestLabel`; the reader is never reached on these paths. */
function createDeps(timers: LabelClientTimers, onAttempt: (k: number, of: number) => void = () => {}): CreateDeps {
  const runReader: RunReader = async () => {
    throw new Error('the reader must not run when the server is unreachable')
  }
  let n = 5000
  return {
    nextU32: () => n++,
    requestLabel: (bits, sampleId) => requestLabel(SERVER, bits, sampleId, timers),
    decodePng: async () => {
      throw new Error('decodePng must not run when the server is unreachable')
    },
    reader: { contract, runReader },
    onAttempt,
  }
}

/** Settles a promise into a value the test can inspect without awaiting it. */
function track<T>(p: Promise<T>) {
  const box: { done: boolean; value?: T; error?: unknown } = { done: false }
  p.then(
    (value) => Object.assign(box, { done: true, value }),
    (error: unknown) => Object.assign(box, { done: true, error }),
  )
  return box
}

/** checkHealth's answer, or the Unreachable it threw, as stateFromHealth takes it. */
async function healthResult(p: Promise<HealthResponse>): Promise<HealthResponse | Unreachable> {
  try {
    return await p
  } catch (err) {
    if (err instanceof Unreachable) return err
    throw err
  }
}

const healthBody = { status: 'ok', bundle_id: '20261129-0c5d0ac', samples: ['sample-1'], uploads: false }

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('label-request timeout (Decision 4)', () => {
  it('is WAKE_TIMEOUT_MS + LABEL_TIME_MS', () => {
    expect(LABEL_REQUEST_TIMEOUT_MS).toBe(WAKE_TIMEOUT_MS + LABEL_TIME_MS)
  })

  it('is not aborted at WAKE_TIMEOUT_MS; aborted at LABEL_REQUEST_TIMEOUT_MS, and runCreate gives unreachable timeout', async () => {
    const server = fakeServer()
    const out = track(runCreate('sample-1', createDeps(server.timers), { serverUrl: SERVER }))
    await vi.advanceTimersByTimeAsync(0)
    expect(server.calls).toHaveLength(1)
    expect(server.calls[0].url).toBe(SERVER + '/label')

    await vi.advanceTimersByTimeAsync(WAKE_TIMEOUT_MS)
    expect(server.calls[0].signal.aborted).toBe(false)
    expect(out.done).toBe(false)

    await vi.advanceTimersByTimeAsync(LABEL_REQUEST_TIMEOUT_MS - WAKE_TIMEOUT_MS - 1)
    expect(server.calls[0].signal.aborted).toBe(false)
    expect(out.done).toBe(false)

    await vi.advanceTimersByTimeAsync(1)
    expect(server.calls[0].signal.aborted).toBe(true)
    expect(out).toEqual({ done: true, value: { kind: 'unreachable', reason: 'timeout' } })
    expect(server.calls).toHaveLength(1) // no second attempt after a timeout
    expect(vi.getTimerCount()).toBe(0)
  })

  it('gives unreachable network on a network error', async () => {
    const server = fakeServer()
    const out = track(runCreate('sample-1', createDeps(server.timers), { serverUrl: SERVER }))
    await vi.advanceTimersByTimeAsync(0)
    server.calls[0].reject(new TypeError('Failed to fetch'))
    await vi.advanceTimersByTimeAsync(0)
    expect(out).toEqual({ done: true, value: { kind: 'unreachable', reason: 'network' } })
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('health-request timeout', () => {
  it('aborts at WAKE_TIMEOUT_MS', async () => {
    const server = fakeServer()
    const res = track(healthResult(checkHealth(SERVER, server.timers)))
    await vi.advanceTimersByTimeAsync(WAKE_TIMEOUT_MS - 1)
    expect(server.calls[0].url).toBe(SERVER + '/health')
    expect(server.calls[0].signal.aborted).toBe(false)
    expect(res.done).toBe(false)

    await vi.advanceTimersByTimeAsync(1)
    expect(server.calls[0].signal.aborted).toBe(true)
    expect(res.done).toBe(true)
    expect(res.value).toBeInstanceOf(Unreachable)
    expect((res.value as Unreachable).reason).toBe('timeout')
  })
})

describe('fallback to the Pre_Made_Labels (20.3, 20.13)', () => {
  /** The screen state of the health-check unreachable path (timeout, network error, 5xx). */
  async function healthUnreachableStates() {
    const states = []
    for (const answer of ['timeout', 'network', '5xx'] as const) {
      const server = fakeServer()
      const res = track(healthResult(checkHealth(SERVER, server.timers)))
      await vi.advanceTimersByTimeAsync(0)
      if (answer === 'timeout') await vi.advanceTimersByTimeAsync(WAKE_TIMEOUT_MS)
      if (answer === 'network') server.calls[0].reject(new TypeError('Failed to fetch'))
      if (answer === '5xx') server.calls[0].resolve(Response.json({ error: 'internal error' }, { status: 503 }))
      await vi.advanceTimersByTimeAsync(0)
      expect(res.value).toBeInstanceOf(Unreachable)
      states.push(stateFromHealth(res.value as HealthResponse | Unreachable))
    }
    return states
  }

  it('a label network error or timeout gives the same state and the same Pre_Made_Labels as the health path', async () => {
    const healthStates = await healthUnreachableStates()

    const labelOutcomes: CreateOutcome[] = [
      { kind: 'unreachable', reason: 'network' },
      { kind: 'unreachable', reason: 'timeout' },
      { kind: 'unreachable', reason: 'server-error' },
    ]
    // The network outcome comes from a real runCreate run, not only from the literal above.
    const server = fakeServer()
    const out = track(runCreate('sample-1', createDeps(server.timers), { serverUrl: SERVER }))
    await vi.advanceTimersByTimeAsync(0)
    server.calls[0].reject(new TypeError('Failed to fetch'))
    await vi.advanceTimersByTimeAsync(0)
    expect(out.value).toEqual(labelOutcomes[0])

    const labelStates = [out.value as CreateOutcome, ...labelOutcomes].map((o) => stateFromCreate(o, 'Oat bar'))
    for (const state of [...healthStates, ...labelStates, stateFromHealth('no-server-url')]) {
      expect(state).toEqual(healthStates[0])
      expect(state).toEqual({ kind: 'unreachable' })
      expect(offeredPreMadeIds(state)).toEqual(offeredPreMadeIds(healthStates[0]))
      expect(offeredPreMadeIds(state)).toEqual([...PRE_MADE_IDS])
    }
    expect(offeredPreMadeIds(stateFromHealth({ ok: true, bundleId: healthBody.bundle_id, samples: healthBody.samples, uploads: false }))).toEqual([])
  })
})

describe('waking up vs "Making your label" (20.2, 20.8, 20.12)', () => {
  /** What the screen shows: the gate's status for the request pending right now. */
  function watcher(gate: HealthGate) {
    let pending: { kind: 'health' } | { kind: 'label'; attempt: number; of: number } = { kind: 'health' }
    let slow = false
    return {
      onSlow: () => {
        slow = true
      },
      start(next: typeof pending) {
        pending = next
        slow = false
      },
      status: (): PendingStatus => gate.status(pending, slow),
    }
  }

  it('shows waking up after 2 s only before the first health 200; after it, a slow label request shows attempt k of 3', async () => {
    const gate = createHealthGate()
    const screen = watcher(gate)
    const server = fakeServer(screen.onSlow)

    // Health request before any 200: nothing for 2 s, then "waking up" with "skip the wait".
    screen.start({ kind: 'health' })
    const health = track(checkHealth(SERVER, server.timers))
    await vi.advanceTimersByTimeAsync(WAKING_UP_AFTER_MS - 1)
    expect(screen.status().kind).toBe('checking')
    await vi.advanceTimersByTimeAsync(1)
    expect(screen.status()).toMatchObject({ kind: 'waking-up', skip: 'Skip the wait' })

    // The first Health_Endpoint 200 confirms the page.
    server.calls[0].resolve(Response.json(healthBody))
    await vi.advanceTimersByTimeAsync(0)
    expect(health.value).toMatchObject({ ok: true })
    gate.confirm()

    // A slow Label_Request after it: "Making your label (attempt k of 3)", never "waking up".
    const deps = createDeps(server.timers, (k, of) => screen.start({ kind: 'label', attempt: k, of }))
    const out = track(runCreate('sample-1', deps, { serverUrl: SERVER }))
    await vi.advanceTimersByTimeAsync(0)
    expect(screen.status()).toEqual({ kind: 'making', attempt: 1, of: MAX_CREATE_ATTEMPTS, text: makingLabelText(1, 3) })
    await vi.advanceTimersByTimeAsync(WAKING_UP_AFTER_MS)
    expect(screen.status()).toEqual({
      kind: 'making',
      attempt: 1,
      of: 3,
      text: 'Making your label (attempt 1 of 3)',
    })
    await vi.advanceTimersByTimeAsync(WAKE_TIMEOUT_MS)
    expect(screen.status().kind).toBe('making')

    // End the run so no timer is left behind.
    await vi.advanceTimersByTimeAsync(LABEL_REQUEST_TIMEOUT_MS)
    expect(out.value).toEqual({ kind: 'unreachable', reason: 'timeout' })
    expect(vi.getTimerCount()).toBe(0)
  })

  it('a slow label request before any health 200 shows waking up', async () => {
    const gate = createHealthGate()
    const screen = watcher(gate)
    const server = fakeServer(screen.onSlow)
    const deps = createDeps(server.timers, (k, of) => screen.start({ kind: 'label', attempt: k, of }))
    const out = track(runCreate('sample-1', deps, { serverUrl: SERVER }))
    await vi.advanceTimersByTimeAsync(WAKING_UP_AFTER_MS - 1)
    expect(screen.status().kind).toBe('making')
    await vi.advanceTimersByTimeAsync(1)
    expect(screen.status().kind).toBe('waking-up')
    await vi.advanceTimersByTimeAsync(LABEL_REQUEST_TIMEOUT_MS)
    expect(out.value).toEqual({ kind: 'unreachable', reason: 'timeout' })
  })
})
