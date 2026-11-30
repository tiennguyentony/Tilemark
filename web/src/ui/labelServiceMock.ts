/**
 * Mock label service, for `npm run dev` without VITE_LABEL_SERVICE_URL only
 * (web-ui spec task 5.1, run instructions). make.ts imports it dynamically inside
 * `if (import.meta.env.DEV)`, so a production build does not contain it.
 *
 * It reports progress over about 4 s and returns the uploaded artwork as the "marked" label.
 * The result is NOT marked: a scanner cannot read it. The page shows "Mock label service".
 */
import { cleanName, LabelServiceError, MAX_NAME_LENGTH, type MakeLabel } from './labelService'

export const MOCK_DURATION_MS = 4000
const STEP_MS = 200
/** IDs the mock hands out; 1001 to 1003 belong to the pre-made labels. */
let nextId = 1004

export interface MockDeps {
  setTimeout(fn: () => void, ms: number): unknown
  createObjectURL(blob: Blob): string
}

export function createMockLabelService(
  deps: MockDeps = {
    setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
    createObjectURL: (b) => URL.createObjectURL(b),
  },
  durationMs = MOCK_DURATION_MS,
): MakeLabel {
  return async (request, onProgress) => {
    const name = cleanName(request.name)
    if (name === null) throw new LabelServiceError('invalid', `name must be 1 to ${MAX_NAME_LENGTH} characters`)
    const steps = Math.max(1, Math.round(durationMs / STEP_MS))
    for (let i = 0; i <= steps; i++) {
      onProgress(i / steps)
      if (i < steps) await new Promise<void>((r) => deps.setTimeout(r, durationMs / steps))
    }
    const url = deps.createObjectURL(request.artwork)
    return { id: nextId++, name, markedUrl: url, originalUrl: url }
  }
}
