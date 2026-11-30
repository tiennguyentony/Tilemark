/**
 * Create flow (create-label task 19.3, design "Create flow", Requirements 14.1, 15.6, 15.8,
 * 16.6 to 16.9, 20.3, 20.5, 20.13). Pure orchestration with injected dependencies, so the retry
 * rules are tested in Node: no DOM, no fetch, no crypto of its own.
 *
 * Each Create_Attempt draws a fresh Product_ID, sends its Message_Bits and the Sample_ID, decodes
 * the returned PNG and runs the Self_Check. The first attempt that passes is shown. A 4xx stops
 * at once (`client-error`); a timeout, network error, 5xx or missing Server_URL gives
 * `unreachable`, which the Create_Screen turns into the Pre_Made_Labels offer.
 */
import type { ReaderContract } from '../../reader/contract'
import type { RgbaFrame, RunReader } from '../../reader/types'
import { MAX_CREATE_ATTEMPTS, SELF_CHECK_THRESHOLD } from './config'
import { Unreachable, type ArtworkChoice, type LabelResponse, type UnreachableReason } from './labelClient'
import { messageBitsFor, pickProductId } from './productId'
import { selfCheck } from './selfCheck'

/** Too-plain message (Requirement 16.8), in the ui-design copy style. */
export const TOO_PLAIN_TITLE = 'This artwork is too plain to carry a mark'
export const TOO_PLAIN_HINT = 'Choose a sample or a busier picture'

export interface CreateDeps {
  /** One unsigned 32-bit random value; `cryptoU32` in the browser. */
  nextU32(): number
  /** `requestLabel` of labelClient.ts bound to the Server_URL and timers. */
  requestLabel(bits: Uint8Array, artwork: ArtworkChoice): Promise<LabelResponse>
  /** PNG Blob to 8-bit RGBA pixels (decodePng.ts in the browser). */
  decodePng(png: Blob): Promise<RgbaFrame>
  /** From the source loadTileReader returned. */
  reader: { contract: ReaderContract; runReader: RunReader }
  /** Called before each Create_Attempt's Label_Request, k from 1 (Requirement 16.9). */
  onAttempt(k: number, of: number): void
}

export interface CreateConfig {
  /** The build's Server_URL (`serverUrl()`); null means no Server_URL (Requirement 20.5). */
  serverUrl: string | null
  /** Defaults to MAX_CREATE_ATTEMPTS. */
  maxAttempts?: number
  /** Defaults to SELF_CHECK_THRESHOLD. */
  threshold?: number
}

export type CreateUnreachableReason = UnreachableReason | 'no-server-url'

export type CreateOutcome =
  | { kind: 'shown'; productId: number; png: Blob; label: RgbaFrame; bundleId: string; passed: number; attempts: number }
  | { kind: 'too-plain'; attempts: number }
  | { kind: 'client-error'; status: number; message: string }
  | { kind: 'unreachable'; reason: CreateUnreachableReason }

/**
 * Runs up to `maxAttempts` Create_Attempts for `artwork` (a Sample_ID or an upload). Errors that
 * are not about the Label_Server (a Reader failure, bad bits) are rethrown; the Create_Screen
 * shows those apart.
 */
export async function runCreate(artwork: ArtworkChoice, deps: CreateDeps, cfg: CreateConfig): Promise<CreateOutcome> {
  if (cfg.serverUrl === null) return { kind: 'unreachable', reason: 'no-server-url' }
  const of = cfg.maxAttempts ?? MAX_CREATE_ATTEMPTS
  const threshold = cfg.threshold ?? SELF_CHECK_THRESHOLD
  if (!Number.isInteger(of) || of < 1) throw new RangeError(`maxAttempts must be an integer >= 1, got ${String(of)}`)

  for (let k = 1; k <= of; k++) {
    const productId = pickProductId(() => deps.nextU32())
    deps.onAttempt(k, of)

    let res: LabelResponse
    try {
      res = await deps.requestLabel(messageBitsFor(productId), artwork)
    } catch (err) {
      if (err instanceof Unreachable) return { kind: 'unreachable', reason: err.reason }
      throw err
    }
    if (!res.ok) return { kind: 'client-error', status: res.status, message: res.message }

    let label: RgbaFrame
    try {
      label = await deps.decodePng(res.png)
    } catch {
      // A 200 whose body is not a PNG breaks the server contract: same as a 5xx.
      return { kind: 'unreachable', reason: 'server-error' }
    }

    const check = await selfCheck(label, deps.reader, productId, threshold)
    if (check.pass) {
      return { kind: 'shown', productId, png: res.png, label, bundleId: res.bundleId, passed: check.passed, attempts: k }
    }
  }
  return { kind: 'too-plain', attempts: of }
}
