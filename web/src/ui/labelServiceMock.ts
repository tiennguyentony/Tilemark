/**
 * Mock label service, for `npm run dev` without a label server URL only
 * (web-ui spec task 5.1, kept by task 8). make.ts imports it dynamically inside
 * `if (import.meta.env.DEV)`, so a production build does not contain it.
 *
 * It waits about 4 s with no progress, like the real service, and returns the artwork as the "marked" label.
 * The result is NOT marked: a scanner cannot read it. The page shows "Mock label service".
 */
import { cleanName, LabelServiceError, MAX_NAME_LENGTH, type MakeLabel } from './labelService'

export const MOCK_DURATION_MS = 4000
/** IDs the mock hands out; 1001 to 1003 belong to the pre-made labels. */
let nextId = 1004

export interface MockDeps {
  setTimeout(fn: () => void, ms: number): unknown
  /** The artwork Blob for a sample_id (the mock has no samples of its own). */
  fetchSample?(sampleId: string): Promise<Blob>
}

export function createMockLabelService(
  deps: MockDeps = { setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms) },
  durationMs = MOCK_DURATION_MS,
): MakeLabel {
  // Like the real Label_Server: one wait, no progress reports.
  return async (request) => {
    const name = cleanName(request.name)
    if (name === null) throw new LabelServiceError('invalid', `name must be 1 to ${MAX_NAME_LENGTH} characters`)
    await new Promise<void>((r) => deps.setTimeout(r, durationMs))
    const art = request.artwork
    let png: Blob
    if (art.kind === 'upload') png = art.blob
    else if (deps.fetchSample) png = await deps.fetchSample(art.sampleId)
    else throw new LabelServiceError('unknownSample', `mock: no sample ${art.sampleId}`)
    return { id: nextId++, name, png, bundleId: 'mock' }
  }
}
