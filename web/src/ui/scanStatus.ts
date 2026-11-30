/**
 * Scan_Page display text (create-label task 18.8, Requirements 19.1 and 19.8, Decision 22).
 *
 * Pure, no DOM: the page turns its state into lines and styles each by `kind`, so nothing
 * has to parse the text. A product name appears only for a Shown_Product, which the Scanner
 * reports after it confirms a read; a parsed Fragment alone never shows a name (ui-design
 * steering). No product name is typed in here: names come from `nameOf` (`config.ts` names
 * first, then the Fragment's, see `sessionProducts`).
 *
 * Imports types only.
 */
import type { ReaderHint } from '../race/tileReader'
import type { SessionProducts } from '../sessionProducts'

export type ReaderState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready' }
  | { readonly kind: 'error'; readonly message: string }

export type ScanLineKind = 'product' | 'id' | 'hint' | 'status' | 'error'

export interface ScanLine {
  readonly kind: ScanLineKind
  readonly text: string
}

export interface ScanStatusInput {
  /** The Scanner's latest Shown_Product; null until it confirms a read. */
  readonly shownId: number | null
  /** The Reader_Hint of the latest frame, or null. */
  readonly hint: ReaderHint | null
  /** AprilTag IDs not found, given with the hint 'show all four corners'. */
  readonly missingTags?: readonly number[]
  readonly nameOf: SessionProducts['nameOf']
  readonly readerState: ReaderState
}

const LOADING = 'Loading reader'
const IDLE = 'Show the label to the camera'

/** First letter upper case, as the Scan_Page shows each hint on its own line. */
function sentenceCase(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** One-line messages carry no trailing period (ui-design steering). */
function noTrailingPeriod(text: string): string {
  return text.trim().replace(/\.+$/, '')
}

/** The lines the Scan_Page shows, top to bottom: product, ID, hint, then status or error. */
export function scanStatusLines(input: ScanStatusInput): readonly ScanLine[] {
  const { shownId, hint, missingTags, nameOf, readerState } = input
  const lines: ScanLine[] = []

  if (shownId !== null) {
    const name = nameOf(shownId)
    if (name !== undefined && name !== '') lines.push({ kind: 'product', text: name })
    lines.push({ kind: 'id', text: `ID ${shownId}` })
  }

  if (hint !== null) {
    // Same wording as the race page's hint line.
    const missing = missingTags?.length ? ` (missing tag ${missingTags.join(', ')})` : ''
    lines.push({ kind: 'hint', text: sentenceCase(hint) + missing })
  }

  if (readerState.kind === 'error') {
    const message = noTrailingPeriod(readerState.message)
    lines.push({ kind: 'error', text: message ? `Reader error: ${message}` : 'Reader error' })
  } else if (readerState.kind === 'loading') {
    lines.push({ kind: 'status', text: LOADING })
  } else if (shownId === null) {
    lines.push({ kind: 'status', text: IDLE })
  }

  return Object.freeze(lines.map((line) => Object.freeze(line)))
}
