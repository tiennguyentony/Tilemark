/**
 * Make a label state (web-ui spec tasks 5.2 and 5.3, Requirements 4.1 to 4.5;
 * design.md "Make a label states").
 *
 * form --Make label (valid)--> submitting --accepted--> marking --done--> result
 * submitting|marking --failed or timeout--> form (inputs kept, error shown)
 *
 * Pure: no DOM, no fetch. The page keeps the artwork Blob; the state holds only a reference.
 */

export const PRESET_COUNT = 3
/** Largest upload accepted, in bytes. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
export const ACCEPTED_TYPES: readonly string[] = Object.freeze(['image/png', 'image/jpeg'])

export type ArtworkRef =
  | { readonly kind: 'preset'; readonly index: number }
  | { readonly kind: 'upload'; readonly fileName: string }

export interface MadeLabel {
  readonly id: number
  readonly name: string
  readonly markedUrl: string
  readonly originalUrl: string
}

export interface MakeError {
  readonly message: string
  readonly technical: string
}

export type MakePhase = 'form' | 'submitting' | 'marking' | 'result'

export interface MakeState {
  readonly phase: MakePhase
  readonly name: string
  readonly artwork: ArtworkRef
  /** "Add a product name" under the field. */
  readonly nameError: string | null
  /** A problem with the chosen upload. */
  readonly artworkError: string | null
  /** The last service error, shown on the form. */
  readonly error: MakeError | null
  /** 0..1 from the service, or null before it reports any. */
  readonly progress: number | null
  readonly result: MadeLabel | null
}

export type MakeEvent =
  | { readonly type: 'setName'; readonly name: string }
  | { readonly type: 'choosePreset'; readonly index: number }
  | { readonly type: 'chooseUpload'; readonly fileName: string; readonly fileType: string; readonly size: number }
  | { readonly type: 'submit' }
  | { readonly type: 'accepted' }
  | { readonly type: 'progress'; readonly fraction: number }
  | { readonly type: 'done'; readonly result: MadeLabel }
  | { readonly type: 'failed'; readonly error: MakeError }

export const MAKE_COPY = Object.freeze({
  nameMissing: 'Add a product name',
  artworkType: 'Choose a PNG or JPG file',
  artworkSize: 'Choose a file under 10 MB',
})

export function initialMakeState(error: MakeError | null = null): MakeState {
  return {
    phase: 'form',
    name: '',
    artwork: { kind: 'preset', index: 0 },
    nameError: null,
    artworkError: null,
    error,
    progress: null,
    result: null,
  }
}

/** True when the reducer accepted a submit: the page should call the label service now. */
export function shouldSend(before: MakeState, after: MakeState): boolean {
  return before.phase === 'form' && after.phase === 'submitting'
}

export function makeReducer(state: MakeState, event: MakeEvent): MakeState {
  switch (event.type) {
    case 'setName':
      if (state.phase !== 'form') return state
      return { ...state, name: event.name, nameError: event.name.trim() === '' ? state.nameError : null }

    case 'choosePreset':
      if (state.phase !== 'form' || !Number.isInteger(event.index) || event.index < 0 || event.index >= PRESET_COUNT) return state
      return { ...state, artwork: { kind: 'preset', index: event.index }, artworkError: null }

    case 'chooseUpload':
      if (state.phase !== 'form') return state
      if (!ACCEPTED_TYPES.includes(event.fileType)) return { ...state, artworkError: MAKE_COPY.artworkType }
      if (event.size > MAX_UPLOAD_BYTES) return { ...state, artworkError: MAKE_COPY.artworkSize }
      return { ...state, artwork: { kind: 'upload', fileName: event.fileName }, artworkError: null }

    case 'submit':
      if (state.phase !== 'form') return state
      if (state.name.trim() === '') return { ...state, nameError: MAKE_COPY.nameMissing }
      return { ...state, phase: 'submitting', nameError: null, error: null, progress: null, result: null }

    case 'accepted':
      return state.phase === 'submitting' ? { ...state, phase: 'marking' } : state

    case 'progress': {
      if (state.phase !== 'submitting' && state.phase !== 'marking') return state
      const fraction = Math.min(1, Math.max(0, Number.isFinite(event.fraction) ? event.fraction : 0))
      return { ...state, phase: 'marking', progress: Math.max(state.progress ?? 0, fraction) }
    }

    case 'done':
      if (state.phase !== 'submitting' && state.phase !== 'marking') return state
      return { ...state, phase: 'result', progress: 1, result: event.result }

    case 'failed':
      if (state.phase !== 'submitting' && state.phase !== 'marking') return state
      // Back to the form with the name and artwork kept.
      return { ...state, phase: 'form', progress: null, error: event.error }
  }
}

/** The download file name: tilemark-<id>.png. */
export function downloadName(id: number): string {
  return `tilemark-${id}.png`
}
