/**
 * The Samples the Create_Screen offers (create-label task 20.1, Requirements 5.4, 5.5, 5.8,
 * Decision 7). A static list, so the previews show even when the Label_Server is down; the
 * screen offers the ids that are both here and in the Health_Endpoint's `samples`.
 * Each preview is `web/public/samples/<id>.png`, a byte-identical copy of the bundle file.
 */
import { siteRoot } from '../siteRoot'

/** The 6 Sample_IDs, `sample-1` first (the default, Requirement 5.5). */
export const SAMPLE_IDS: readonly string[] = Object.freeze([
  'sample-1',
  'sample_01',
  'sample_02',
  'sample_03',
  'sample_04',
  'sample_05',
])

/** The Sample selected when the Create_Screen opens (Requirement 5.5). */
export const DEFAULT_SAMPLE_ID = SAMPLE_IDS[0]

/** The preview file name of a Sample under `web/public/samples/`. */
export function samplePreviewFile(id: string): string {
  return id + '.png'
}

/** The Sample_Preview URL, <root>/samples/<id>.png, relative to the site root (Decision 21). */
export function samplePreviewUrl(id: string, root: URL = siteRoot()): string {
  return new URL('samples/' + samplePreviewFile(id), root).href
}
