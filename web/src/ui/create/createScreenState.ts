/**
 * Create_Screen state (design "Web state", create-label task 19.5; rendered by task 20.3's
 * createScreen.ts). Pure: maps the health check's answer and runCreate's outcome to the
 * `CreateScreenState` of design.md, so the fallback rule is tested in Node.
 *
 * Requirement 20.13 / Decision 4: a Label_Request that times out, fails on the network or gets a
 * 5xx gives the same `unreachable` state, offering the same Pre_Made_Labels, as the health-check
 * unreachable path (20.3) and the no-Server_URL path (20.5).
 */
import { PRE_MADE_IDS } from './config'
import type { CreateOutcome } from './createFlow'
import { Unreachable, type HealthResponse } from './labelClient'

export type CreateScreenState =
  | { kind: 'idle'; health: 'pending' | 'ok' | 'waking' | 'unreachable' }
  | { kind: 'working'; attempt: number; of: number }
  | { kind: 'result'; source: 'created' | 'pre-made'; productId: number; productName: string; png: Blob; bundleId: string }
  | { kind: 'too-plain' }
  | { kind: 'error'; message: string }
  | { kind: 'unreachable' } // offers the Pre_Made_Labels

const UNREACHABLE: CreateScreenState = Object.freeze({ kind: 'unreachable' })

/**
 * State after the health check: what `checkHealth` returned, the `Unreachable` it threw, or
 * `'no-server-url'` when the build has no Server_URL. A 4xx on `/health` is outside the server
 * contract, so it counts as unreachable too.
 */
export function stateFromHealth(result: HealthResponse | Unreachable | 'no-server-url'): CreateScreenState {
  if (result === 'no-server-url' || result instanceof Unreachable || !result.ok) return UNREACHABLE
  return { kind: 'idle', health: 'ok' }
}

/** State after `runCreate`; `productName` is the trimmed name the user typed. */
export function stateFromCreate(outcome: CreateOutcome, productName: string): CreateScreenState {
  switch (outcome.kind) {
    case 'shown':
      return {
        kind: 'result',
        source: 'created',
        productId: outcome.productId,
        productName,
        png: outcome.png,
        bundleId: outcome.bundleId,
      }
    case 'too-plain':
      return { kind: 'too-plain' }
    case 'client-error':
      return { kind: 'error', message: outcome.message }
    case 'unreachable':
      return UNREACHABLE
  }
}

/** The Pre_Made_IDs a state offers: all of them in the unreachable state, none otherwise. */
export function offeredPreMadeIds(state: CreateScreenState): readonly number[] {
  return state.kind === 'unreachable' ? PRE_MADE_IDS : []
}
