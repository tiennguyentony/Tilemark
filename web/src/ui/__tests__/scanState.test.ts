// Scan state reducer and panel copy (web-ui spec task 4.2, Requirements 3.2 to 3.10).
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { cameraErrorCopy, cameraStoppedCopy, cameraUnavailableCopy } from '../cameraErrors'
import {
  COPY,
  formatSeconds,
  INITIAL_SCAN_STATE,
  isReading,
  LOST_AFTER_FRAMES,
  panelModel,
  scanReducer,
  SKIP_LOADING_MS,
  type ScanEvent,
  type ScanState,
} from '../scanState'

const run = (events: ScanEvent[], from: ScanState = INITIAL_SCAN_STATE) => events.reduce(scanReducer, from)
const outline = { quad: [[1, 1], [9, 1], [9, 9], [1, 9]] as const, frame: { width: 100, height: 100 } }
const blocked = cameraErrorCopy({ name: 'NotAllowedError', message: 'Permission denied' })

describe('camera (3.2, 3.3, 3.4)', () => {
  it('starts with Camera off and the Turn on camera button', () => {
    const m = panelModel(INITIAL_SCAN_STATE, { now: 0 })
    expect(m.status).toEqual({ text: 'Camera off', tone: 'idle' })
    expect(m.hint).toBe('Tilemark reads the package through your camera')
    expect(m.detail).toBe('Chrome will ask once. Tap Allow')
    expect(m.button).toEqual({ label: 'Turn on camera', action: 'turnOn' })
  })

  it('NotAllowedError shows Camera blocked, the steps, the technical line and Reload', () => {
    const s = run([{ type: 'turnOn' }, { type: 'cameraFailed', error: blocked }])
    expect(s.view.kind).toBe('blocked')
    const m = panelModel(s, { now: 0 })
    expect(m.alert).toBe(true)
    expect(m.status).toEqual({ text: 'Camera blocked', tone: 'error' })
    expect(m.hint).toBe('Allow camera access for this site, then reload')
    expect(m.detail).toMatch(/^In Chrome/)
    expect(m.technical).toBe('NotAllowedError: Permission denied')
    expect(m.button).toEqual({ label: 'Reload', action: 'reload' })
  })

  it('no getUserMedia asks for HTTPS with the technical line', () => {
    const s = run([{ type: 'turnOn' }, { type: 'cameraFailed', error: cameraUnavailableCopy(false) }])
    const m = panelModel(s, { now: 0 })
    expect(m.hint).toBe('This page needs HTTPS to use the camera')
    expect(m.technical).toMatch(/secure context/)
  })

  it('a stream that ends stops the page from any state', () => {
    const s = run([{ type: 'turnOn' }, { type: 'readerReady', at: 0 }, { type: 'cameraStarted', at: 0 }, { type: 'streamEnded', error: cameraStoppedCopy() }])
    expect(s.view.kind).toBe('stopped')
    expect(isReading(s)).toBe(false)
    expect(panelModel(s, { now: 0 }).hint).toBe('Camera stopped. Reload to continue')
  })
})

describe('reader loading (3.5)', () => {
  const loading = run([{ type: 'turnOn' }, { type: 'cameraStarted', at: 1000 }])

  it('waits for the reader after the camera starts', () => {
    expect(loading.view).toEqual({ kind: 'loadingReader', since: 1000 })
    expect(isReading(loading)).toBe(false)
  })

  it('shows Loading the reader with a bar from the bytes downloaded, after 300 ms', () => {
    const s = scanReducer(loading, { type: 'readerProgress', load: { received: 2_000_000, total: 8_000_000 } })
    const early = panelModel(s, { now: 1000 + SKIP_LOADING_MS - 1 })
    expect(early.status?.text).not.toBe(COPY.loading)
    expect(early.progress).toBeNull()
    const m = panelModel(s, { now: 1000 + SKIP_LOADING_MS })
    expect(m.status).toEqual({ text: 'Loading the reader', tone: 'busy' })
    expect(m.progress).toBe(0.25)
    expect(m.meta).toBe('reader loading · 2.0 of 8.0 MB')
  })

  it('shows no bar without a total', () => {
    const s = scanReducer(loading, { type: 'readerProgress', load: { received: 1_500_000, total: null } })
    const m = panelModel(s, { now: 5000 })
    expect(m.progress).toBeNull()
    expect(m.meta).toBe('reader loading · 1.5 MB')
  })

  it('goes to Looking when the reader is ready, or straight there if it was ready first', () => {
    expect(scanReducer(loading, { type: 'readerReady', at: 2000 }).view.kind).toBe('looking')
    const s = run([{ type: 'readerReady', at: 5 }, { type: 'turnOn' }, { type: 'cameraStarted', at: 10 }])
    expect(s.view.kind).toBe('looking')
    expect(s.lookingSince).toBe(10)
  })

  it('a reader failure shows the plain line, the technical line and Reload', () => {
    const s = scanReducer(loading, { type: 'readerFailed', technical: 'Error: GET contract.json failed with 404' })
    const m = panelModel(s, { now: 0 })
    expect(m.hint).toBe('The reader did not load. Reload to try again')
    expect(m.technical).toBe('Error: GET contract.json failed with 404')
    expect(m.alert).toBe(true)
  })
})

describe('reading (3.6 to 3.10)', () => {
  const looking = run([{ type: 'readerReady', at: 0 }, { type: 'turnOn' }, { type: 'cameraStarted', at: 1000 }])

  it('Looking says to point the camera at any side', () => {
    const m = panelModel(looking, { now: 0, debug: 'bundle b · reader wasm' })
    expect(m.status).toEqual({ text: 'Looking', tone: 'active' })
    expect(m.hint).toBe('Point the camera at any side of the package')
    expect(m.meta).toBe('bundle b · reader wasm')
    expect(m.button).toBeNull()
    expect(isReading(looking)).toBe(true)
  })

  it('a candidate tile is Not sure yet, with no product', () => {
    const s = scanReducer(looking, { type: 'frame', outline, hint: null })
    expect(s.view.kind).toBe('notSure')
    const m = panelModel(s, { now: 0 })
    expect(m.status).toEqual({ text: 'Not sure yet', tone: 'unsure' })
    expect(m.hint).toBe('Hold still, or move a little closer')
    expect(m.product).toBeNull()
    expect(m.readLine).toBeNull()
  })

  it(`goes back to Looking after ${LOST_AFTER_FRAMES} frames without a tile`, () => {
    let s = scanReducer(looking, { type: 'frame', outline, hint: null })
    for (let i = 1; i < LOST_AFTER_FRAMES; i++) {
      s = scanReducer(s, { type: 'frame', outline: null, hint: null })
      expect(s.view.kind).toBe('notSure')
    }
    s = scanReducer(s, { type: 'frame', outline: null, hint: null })
    expect(s.view.kind).toBe('looking')
  })

  it('a confirmed read shows Confirmed · ID, the name, the read time from Looking, and Scan another', () => {
    const s = run([{ type: 'frame', outline, hint: null }, { type: 'confirmed', id: 1001, name: 'Oat Bar', at: 1840, outline }], looking)
    expect(isReading(s)).toBe(false)
    const m = panelModel(s, { now: 0 })
    expect(m.sheet).toBe(true)
    expect(m.readLine).toBe('Confirmed · ID 1001')
    expect(m.product).toBe('Oat Bar')
    expect(m.readTime).toBe('Read in 0.84 s')
    expect(m.button).toEqual({ label: 'Scan another', action: 'scanAnother' })
    expect(m.status).toBeNull()
  })

  it('Scan another clears the result and returns to Looking with a new start time', () => {
    const confirmed = run([{ type: 'confirmed', id: 1001, name: 'Oat Bar', at: 1840, outline }], looking)
    const s = scanReducer(confirmed, { type: 'scanAnother', at: 9000 })
    expect(s.view).toEqual({ kind: 'looking', hint: null })
    expect(s.lookingSince).toBe(9000)
    expect(isReading(s)).toBe(true)
  })

  it('ignores reads that arrive when not reading', () => {
    const blockedState = run([{ type: 'turnOn' }, { type: 'cameraFailed', error: blocked }])
    expect(scanReducer(blockedState, { type: 'confirmed', id: 1001, name: 'x', at: 0, outline })).toBe(blockedState)
    expect(scanReducer(INITIAL_SCAN_STATE, { type: 'frame', outline, hint: null })).toBe(INITIAL_SCAN_STATE)
  })
})

describe('properties', () => {
  const event: fc.Arbitrary<ScanEvent> = fc.oneof(
    fc.constant({ type: 'turnOn' } as const),
    fc.nat(10_000).map((at) => ({ type: 'cameraStarted', at }) as const),
    fc.constant({ type: 'cameraFailed', error: blocked } as const),
    fc.nat(10_000).map((received) => ({ type: 'readerProgress', load: { received, total: 10_000 } }) as const),
    fc.nat(10_000).map((at) => ({ type: 'readerReady', at }) as const),
    fc.constant({ type: 'readerFailed', technical: 'Error: x' } as const),
    fc.boolean().map((b) => ({ type: 'frame', outline: b ? outline : null, hint: null }) as const),
    fc.record({ id: fc.integer({ min: 1, max: 9999 }), at: fc.nat(20_000) }).map(({ id, at }) => ({ type: 'confirmed', id, name: 'NAME-XYZ', at, outline }) as const),
    fc.nat(20_000).map((at) => ({ type: 'scanAnother', at }) as const),
    fc.constant({ type: 'streamEnded', error: cameraStoppedCopy() } as const),
  )

  it('the product name appears only on the confirmed view; one-line copy has no "!" or trailing "."', () => {
    fc.assert(
      fc.property(fc.array(event, { maxLength: 30 }), fc.nat(30_000), (events, now) => {
        const s = run(events)
        const m = panelModel(s, { now })
        const all = [m.status?.text, m.readLine, m.product, m.readTime, m.hint, m.detail, m.button?.label].filter(
          (t): t is string => typeof t === 'string',
        )
        if (s.view.kind !== 'confirmed') for (const t of all) expect(t).not.toContain('NAME-XYZ')
        for (const t of all) {
          expect(t).not.toMatch(/!/)
          expect(t).not.toMatch(/\.$/)
        }
        if (m.progress !== null) expect(m.progress).toBeGreaterThanOrEqual(0)
      }),
    )
  })
})

describe('formatSeconds', () => {
  it('has two decimals', () => {
    expect(formatSeconds(840)).toBe('0.84')
    expect(formatSeconds(-5)).toBe('0.00')
  })
})
