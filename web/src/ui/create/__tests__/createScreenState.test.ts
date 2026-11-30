// Create_Screen state (create-label task 20.4, Requirements 15.4, 15.6, 15.8, 20.5; task 20.3's
// gate choices). Pure functions of createScreenState.ts, run in Node.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { WEB_DIR } from '../../../reader/__tests__/fixtures'
import { PRE_MADE_IDS } from '../config'
import type { CreateOutcome } from '../createFlow'
import { Unreachable } from '../labelClient'
import { validateProductName } from '../productName'
import { SAMPLE_IDS } from '../samples'
import {
  NO_SERVER_TITLE,
  PRE_MADE_HINT,
  UNREACHABLE_TITLE,
  canCreate,
  chooseSample,
  offeredPreMadeIds,
  offeredSampleIds,
  stateFromCreate,
  stateFromHealth,
  statusMessage,
  type CreateGate,
  type CreateScreenState,
} from '../createScreenState'

const OK_GATE: CreateGate = { nameOk: true, sampleOk: true, hasServerUrl: true, readerOk: true }
const IDLE_OK: CreateScreenState = { kind: 'idle', health: 'ok' }
const png = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' })

describe('canCreate (15.4, 15.6, 15.8)', () => {
  it.each(['', '   ', 'x'.repeat(61), '\uD800'])('is disabled for the invalid name %j', (raw) => {
    const nameOk = validateProductName(raw).ok
    expect(nameOk).toBe(false)
    expect(canCreate(IDLE_OK, { ...OK_GATE, nameOk })).toBe(false)
  })

  it('is enabled for a valid name with every other gate open', () => {
    expect(canCreate(IDLE_OK, { ...OK_GATE, nameOk: validateProductName('  Hearth & Hex  ').ok })).toBe(true)
  })

  it('is disabled while Create_Attempts run and while a result is shown', () => {
    expect(canCreate({ kind: 'working', attempt: 1, of: 3 }, OK_GATE)).toBe(false)
    expect(canCreate({ kind: 'working', attempt: 3, of: 3 }, OK_GATE)).toBe(false)
    const shown = stateFromCreate(
      { kind: 'shown', productId: 4242, png, label: { width: 1, height: 1, data: new Uint8ClampedArray(4) }, bundleId: 'b', passed: 2, attempts: 1 } as CreateOutcome,
      'Name',
    )
    expect(shown.kind).toBe('result')
    expect(canCreate(shown, OK_GATE)).toBe(false)
  })

  it('a 4xx gives the error state with the server message and re-enables Create', () => {
    const state = stateFromCreate({ kind: 'client-error', status: 400, message: 'bits must be 64 characters' }, 'Name')
    expect(state).toEqual({ kind: 'error', message: 'bits must be 64 characters' })
    expect(canCreate(state, OK_GATE)).toBe(true)
    expect(statusMessage(state, null, true)).toEqual({ tone: 'error', title: 'bits must be 64 characters', detail: '', skip: false })
  })

  it('too-plain re-enables Create', () => {
    const state = stateFromCreate({ kind: 'too-plain', attempts: 3 }, 'Name')
    expect(state).toEqual({ kind: 'too-plain' })
    expect(canCreate(state, OK_GATE)).toBe(true)
  })

  it('is enabled in the unreachable state while a Server_URL exists (20.3 choice)', () => {
    const state = stateFromHealth(new Unreachable('timeout'))
    expect(state.kind).toBe('unreachable')
    expect(canCreate(state, OK_GATE)).toBe(true)
  })

  it('is disabled without a Server_URL or when the Reader_Core failed (20.3 choice)', () => {
    for (const state of [IDLE_OK, stateFromHealth('no-server-url')]) {
      expect(canCreate(state, { ...OK_GATE, hasServerUrl: false })).toBe(false)
      expect(canCreate(state, { ...OK_GATE, readerOk: false })).toBe(false)
    }
  })
})

describe('unreachable state and Pre_Made_Labels (20.5, 20.3, 20.13)', () => {
  it('no Server_URL gives the unreachable state with the Pre_Made_Labels', () => {
    const state = stateFromHealth('no-server-url')
    expect(state).toEqual({ kind: 'unreachable' })
    expect([...offeredPreMadeIds(state)]).toEqual([...PRE_MADE_IDS])
    expect([...offeredPreMadeIds(state)]).toEqual([1001, 1002, 1003])
    expect(statusMessage(state, null, false)).toEqual({ tone: 'neutral', title: NO_SERVER_TITLE, detail: PRE_MADE_HINT, skip: false })
  })

  it('health timeout, network error, 5xx and health 4xx all give the same unreachable state', () => {
    const results = [
      new Unreachable('timeout'),
      new Unreachable('network'),
      new Unreachable('server-error'),
      { ok: false as const, status: 404, message: 'not found' },
    ]
    for (const r of results) {
      const state = stateFromHealth(r)
      expect(state).toEqual({ kind: 'unreachable' })
      expect([...offeredPreMadeIds(state)]).toEqual([...PRE_MADE_IDS])
      expect(statusMessage(state, null, true)?.title).toBe(UNREACHABLE_TITLE)
    }
  })

  it('an unreachable Create outcome gives the same state as the health path', () => {
    expect(stateFromCreate({ kind: 'unreachable', reason: 'timeout' }, 'Name')).toEqual(stateFromHealth('no-server-url'))
  })

  it('a health 200 gives idle ok and offers no Pre_Made_Labels', () => {
    const state = stateFromHealth({ ok: true, bundleId: 'b', samples: ['sample-1'], uploads: false })
    expect(state).toEqual(IDLE_OK)
    expect(offeredPreMadeIds(state)).toEqual([])
  })
})

describe('offered Samples (design "Samples and previews")', () => {
  it('before the health answer: the whole static list', () => {
    expect(offeredSampleIds(null)).toEqual([...SAMPLE_IDS])
  })

  it('after the health answer: the intersection, in the static order', () => {
    expect(offeredSampleIds(['sample_05', 'unknown', 'sample-1', 'sample_02'])).toEqual(['sample-1', 'sample_02', 'sample_05'])
    expect(offeredSampleIds([...SAMPLE_IDS, 'sample_06'])).toEqual([...SAMPLE_IDS])
  })

  it('a health list with none of the six: no Sample, Create disabled, the empty message in the page', () => {
    const offered = offeredSampleIds(['other_01', 'other_02'])
    expect(offered).toEqual([])
    const selected = chooseSample('sample-1', offered)
    expect(selected).toBeNull()
    expect(canCreate(IDLE_OK, { ...OK_GATE, sampleOk: selected !== null })).toBe(false)
    const html = readFileSync(join(WEB_DIR, 'create', 'index.html'), 'utf8')
    expect(html).toMatch(/<p id="samples-empty"[^>]*>The label server offers none of these samples<\/p>/)
  })

  it('chooseSample keeps an offered selection, else falls back to the first offered', () => {
    expect(chooseSample('sample_03', SAMPLE_IDS)).toBe('sample_03')
    expect(chooseSample('sample_03', ['sample-1', 'sample_04'])).toBe('sample-1')
    expect(chooseSample(null, ['sample_04'])).toBe('sample_04')
  })
})
