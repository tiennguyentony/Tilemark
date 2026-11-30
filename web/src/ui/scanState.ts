/**
 * Scan page state (web-ui spec task 4.2, Requirements 3.2 to 3.10; design.md "Scan states").
 *
 * cameraOff --turnOn--> requesting --cameraStarted--> loadingReader --readerReady--> looking
 * requesting --cameraFailed--> blocked (Reload)
 * looking --candidate--> notSure --lost--> looking
 * looking|notSure --confirmed--> confirmed --scanAnother--> looking
 * any --streamEnded--> stopped
 *
 * Pure: no DOM, no camera, no timers. Times are passed in as numbers (ms). `panelModel` turns a
 * state into what the bottom panel shows, so the copy rules (no product before a confirmed read,
 * no trailing period, no exclamation marks) are tested without a browser.
 *
 * The reader's hints keep their type (`ReaderHint`); the display copy is mapped here.
 */
import type { ReaderHint } from '../race/tileReader'
import type { CameraErrorCopy } from './cameraErrors'
import type { Quad, Size } from './tileOverlay'

/** A tile outline in the reader's frame pixels. */
export interface Outline {
  readonly quad: Quad
  readonly frame: Size
}

export interface ReaderLoad {
  readonly received: number
  /** Bytes expected, or null when unknown (no bar then). */
  readonly total: number | null
}

export type ScanView =
  | { readonly kind: 'cameraOff' }
  | { readonly kind: 'requesting' }
  | { readonly kind: 'blocked'; readonly error: CameraErrorCopy }
  | { readonly kind: 'loadingReader'; readonly since: number }
  | { readonly kind: 'looking'; readonly hint: ReaderHint | null }
  | { readonly kind: 'notSure'; readonly outline: Outline; readonly hint: ReaderHint | null; readonly misses: number }
  | {
      readonly kind: 'confirmed'
      readonly id: number
      /** Product name from config.ts or the Fragment; undefined when the ID has none. */
      readonly name: string | undefined
      readonly readMs: number
      readonly outline: Outline | null
    }
  | { readonly kind: 'stopped'; readonly error: CameraErrorCopy }
  | { readonly kind: 'readerFailed'; readonly technical: string }

export interface ScanState {
  readonly view: ScanView
  /** The camera stream is running. */
  readonly cameraOn: boolean
  /** The reader model is loaded and a frame reader exists. */
  readonly readerReady: boolean
  readonly load: ReaderLoad | null
  /** When the current Looking started; the "Read in" time runs from here. */
  readonly lookingSince: number | null
}

export type ScanEvent =
  | { readonly type: 'turnOn' }
  | { readonly type: 'cameraStarted'; readonly at: number }
  | { readonly type: 'cameraFailed'; readonly error: CameraErrorCopy }
  | { readonly type: 'readerProgress'; readonly load: ReaderLoad }
  | { readonly type: 'readerReady'; readonly at: number }
  | { readonly type: 'readerFailed'; readonly technical: string }
  /** One read frame that confirmed nothing: its tile outline (or null) and the reader's hint. */
  | { readonly type: 'frame'; readonly outline: Outline | null; readonly hint: ReaderHint | null }
  | {
      readonly type: 'confirmed'
      readonly id: number
      readonly name: string | undefined
      readonly at: number
      readonly outline: Outline | null
    }
  | { readonly type: 'scanAnother'; readonly at: number }
  | { readonly type: 'streamEnded'; readonly error: CameraErrorCopy }

/** Frames in a row without a tile before Not sure yet goes back to Looking. */
export const LOST_AFTER_FRAMES = 3

/** A cached model that loads faster than this never shows the loading state (design.md). */
export const SKIP_LOADING_MS = 300

export const INITIAL_SCAN_STATE: ScanState = Object.freeze({
  view: Object.freeze({ kind: 'cameraOff' as const }),
  cameraOn: false,
  readerReady: false,
  load: null,
  lookingSince: null,
})

function looking(state: ScanState, at: number): ScanState {
  return { ...state, view: { kind: 'looking', hint: null }, lookingSince: at }
}

/** Terminal views: only a reload leaves them. */
function isTerminal(view: ScanView): boolean {
  return view.kind === 'blocked' || view.kind === 'stopped' || view.kind === 'readerFailed'
}

export function scanReducer(state: ScanState, event: ScanEvent): ScanState {
  const view = state.view
  switch (event.type) {
    case 'turnOn':
      return view.kind === 'cameraOff' ? { ...state, view: { kind: 'requesting' } } : state

    case 'cameraStarted': {
      if (view.kind !== 'requesting' && view.kind !== 'cameraOff') return state
      const next = { ...state, cameraOn: true }
      return state.readerReady ? looking(next, event.at) : { ...next, view: { kind: 'loadingReader', since: event.at } }
    }

    case 'cameraFailed':
      if (view.kind !== 'requesting' && view.kind !== 'cameraOff') return state
      return { ...state, cameraOn: false, view: { kind: 'blocked', error: event.error } }

    case 'readerProgress':
      return { ...state, load: event.load }

    case 'readerReady': {
      const next = { ...state, readerReady: true }
      return view.kind === 'loadingReader' ? looking(next, event.at) : next
    }

    case 'readerFailed':
      if (isTerminal(view) && view.kind !== 'readerFailed') return state
      return { ...state, readerReady: false, view: { kind: 'readerFailed', technical: event.technical } }

    case 'frame':
      if (view.kind === 'looking') {
        return event.outline
          ? { ...state, view: { kind: 'notSure', outline: event.outline, hint: event.hint, misses: 0 } }
          : view.hint === event.hint ? state : { ...state, view: { kind: 'looking', hint: event.hint } }
      }
      if (view.kind === 'notSure') {
        if (event.outline) return { ...state, view: { kind: 'notSure', outline: event.outline, hint: event.hint, misses: 0 } }
        const misses = view.misses + 1
        return misses >= LOST_AFTER_FRAMES
          ? { ...state, view: { kind: 'looking', hint: event.hint } }
          : { ...state, view: { ...view, misses } }
      }
      return state

    case 'confirmed':
      if (view.kind !== 'looking' && view.kind !== 'notSure') return state
      return {
        ...state,
        view: {
          kind: 'confirmed',
          id: event.id,
          name: event.name,
          readMs: Math.max(0, event.at - (state.lookingSince ?? event.at)),
          outline: event.outline,
        },
      }

    case 'scanAnother':
      return view.kind === 'confirmed' ? looking(state, event.at) : state

    case 'streamEnded':
      if (view.kind === 'blocked' || view.kind === 'stopped') return state
      return { ...state, cameraOn: false, view: { kind: 'stopped', error: event.error } }
  }
}

/** True when the reader should be fed frames. */
export function isReading(state: ScanState): boolean {
  return state.cameraOn && state.readerReady && (state.view.kind === 'looking' || state.view.kind === 'notSure')
}

// ---------------------------------------------------------------------------
// What the panel shows
// ---------------------------------------------------------------------------

export type StatusTone = 'idle' | 'busy' | 'active' | 'unsure' | 'error'
export type PanelAction = 'turnOn' | 'reload' | 'scanAnother'

export interface PanelModel {
  /** The result sheet (--tm-surface, 16 px top radius) instead of the plain panel. */
  readonly sheet: boolean
  readonly status: { readonly text: string; readonly tone: StatusTone } | null
  /** "Confirmed · ID 1001", accent, on the result sheet only. */
  readonly readLine: string | null
  /** Product name at display size, on the result sheet only. */
  readonly product: string | null
  /** "Read in 0.84 s". */
  readonly readTime: string | null
  /** The one line at 20/28. */
  readonly hint: string | null
  /** A secondary line at 16/24. */
  readonly detail: string | null
  /** The browser's error as a muted mono line. */
  readonly technical: string | null
  /** 0..1 for the progress bar; null for no bar. */
  readonly progress: number | null
  /** A muted mono line (download size, debug). */
  readonly meta: string | null
  readonly button: { readonly label: string; readonly action: PanelAction } | null
  /** role="alert" for errors. */
  readonly alert: boolean
}

const EMPTY: PanelModel = {
  sheet: false,
  status: null,
  readLine: null,
  product: null,
  readTime: null,
  hint: null,
  detail: null,
  technical: null,
  progress: null,
  meta: null,
  button: null,
  alert: false,
}

export const COPY = Object.freeze({
  cameraOff: 'Camera off',
  cameraOffHint: 'Tilemark reads the package through your camera',
  cameraOffDetail: 'Chrome will ask once. Tap Allow',
  turnOn: 'Turn on camera',
  starting: 'Starting the camera',
  loading: 'Loading the reader',
  loadingHint: 'Getting ready to read',
  looking: 'Looking',
  lookingHint: 'Point the camera at any side of the package',
  notSure: 'Not sure yet',
  reload: 'Reload',
  scanAnother: 'Scan another',
  readerFailed: 'Reader off',
  readerFailedHint: 'The reader did not load. Reload to try again',
})

/** The Not sure yet hint for the reader's distance hint. */
export function notSureHint(hint: ReaderHint | null): string {
  // Requirement 3.7 copy, unless the reader says the tile is already too large.
  return hint === 'farther' ? 'Hold still, or move a little farther away' : 'Hold still, or move a little closer'
}

/** Seconds with two decimals, for "Read in 0.84 s". */
export function formatSeconds(ms: number): string {
  return (Math.max(0, ms) / 1000).toFixed(2)
}

/** Megabytes with one decimal. */
export function formatMegabytes(bytes: number): string {
  return (bytes / 1_000_000).toFixed(1)
}

export interface PanelContext {
  /** ms now, to hold back the loading state for a cached model. */
  readonly now: number
  /** Debug line: bundle and execution provider, shown while reading. */
  readonly debug?: string
}

export function panelModel(state: ScanState, ctx: PanelContext): PanelModel {
  const view = state.view
  switch (view.kind) {
    case 'cameraOff':
      return {
        ...EMPTY,
        status: { text: COPY.cameraOff, tone: 'idle' },
        hint: COPY.cameraOffHint,
        detail: COPY.cameraOffDetail,
        button: { label: COPY.turnOn, action: 'turnOn' },
      }
    case 'requesting':
      return {
        ...EMPTY,
        status: { text: COPY.starting, tone: 'busy' },
        hint: COPY.cameraOffHint,
        detail: COPY.cameraOffDetail,
      }
    case 'blocked':
    case 'stopped':
      return {
        ...EMPTY,
        alert: true,
        status: { text: view.error.status, tone: 'error' },
        hint: view.error.message,
        detail: view.error.steps ?? null,
        technical: view.error.technical,
        button: { label: COPY.reload, action: 'reload' },
      }
    case 'readerFailed':
      return {
        ...EMPTY,
        alert: true,
        status: { text: COPY.readerFailed, tone: 'error' },
        hint: COPY.readerFailedHint,
        technical: view.technical,
        button: { label: COPY.reload, action: 'reload' },
      }
    case 'loadingReader': {
      if (ctx.now - view.since < SKIP_LOADING_MS) {
        return { ...EMPTY, status: { text: COPY.starting, tone: 'busy' }, hint: COPY.loadingHint }
      }
      const load = state.load
      const fraction = load && load.total ? Math.min(1, load.received / load.total) : null
      const meta = load
        ? load.total
          ? `reader loading · ${formatMegabytes(load.received)} of ${formatMegabytes(load.total)} MB`
          : `reader loading · ${formatMegabytes(load.received)} MB`
        : null
      return {
        ...EMPTY,
        status: { text: COPY.loading, tone: 'busy' },
        hint: COPY.loadingHint,
        progress: fraction,
        meta,
      }
    }
    case 'looking':
      return {
        ...EMPTY,
        status: { text: COPY.looking, tone: 'active' },
        hint: COPY.lookingHint,
        meta: ctx.debug ?? null,
      }
    case 'notSure':
      return {
        ...EMPTY,
        status: { text: COPY.notSure, tone: 'unsure' },
        hint: notSureHint(view.hint),
        meta: ctx.debug ?? null,
      }
    case 'confirmed':
      return {
        ...EMPTY,
        sheet: true,
        readLine: `Confirmed · ID ${view.id}`,
        product: view.name !== undefined && view.name !== '' ? view.name : null,
        readTime: `Read in ${formatSeconds(view.readMs)} s`,
        button: { label: COPY.scanAnother, action: 'scanAnother' },
      }
  }
}
