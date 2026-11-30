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
import { TOO_PLAIN_HINT, TOO_PLAIN_TITLE, type CreateOutcome } from './createFlow'
import type { PendingStatus } from './healthGate'
import { Unreachable, type HealthResponse } from './labelClient'
import { SAMPLE_IDS } from './samples'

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

// ---------------------------------------------------------------------------
// Helpers for createScreen.ts and main.ts (create-label task 20.3). Pure.
// ---------------------------------------------------------------------------

/**
 * The Samples the Create_Screen offers: the static list (samples.ts) before the health answer
 * (`healthSamples` null), else the static ids that the Health_Endpoint also lists, in the static
 * list's order (design "Samples and previews").
 */
export function offeredSampleIds(
  healthSamples: readonly string[] | null,
  all: readonly string[] = SAMPLE_IDS,
): string[] {
  if (healthSamples === null) return [...all]
  const listed = new Set(healthSamples)
  return all.filter((id) => listed.has(id))
}

/** The selected Sample if it is still offered, else the first offered one, else null. */
export function chooseSample(selected: string | null, offered: readonly string[]): string | null {
  if (selected !== null && offered.includes(selected)) return selected
  return offered[0] ?? null
}

/** The idle health state turns to "waking" once the health request has been pending for 2 s. */
export function withHealthSlow(state: CreateScreenState): CreateScreenState {
  return state.kind === 'idle' && state.health === 'pending' ? { kind: 'idle', health: 'waking' } : state
}

export interface CreateGate {
  /** validateProductName(...).ok */
  readonly nameOk: boolean
  /** A Sample is selected and offered. */
  readonly sampleOk: boolean
  /** The build has a Server_URL. */
  readonly hasServerUrl: boolean
  /** The Reader_Core has not failed to load (loading counts as ok; Create waits for it). */
  readonly readerOk: boolean
}

/**
 * Whether Create is enabled (Requirements 15.4, 15.6, 15.8): never while Create_Attempts run or a
 * result is shown; otherwise only with an accepted Product_Name, an offered Sample, a Server_URL
 * and a Reader_Core that has not failed. After a 4xx (`error`), too-plain or unreachable it is
 * enabled again, so the visitor can retry.
 */
export function canCreate(state: CreateScreenState, gate: CreateGate): boolean {
  if (state.kind === 'working' || state.kind === 'result') return false
  return gate.nameOk && gate.sampleOk && gate.hasServerUrl && gate.readerOk
}

/** Unreachable copy (Requirements 20.3, 20.5, 20.13), in the ui-design copy style. */
export const UNREACHABLE_TITLE = 'The label server is not reachable'
export const NO_SERVER_TITLE = 'This site has no label server'
export const PRE_MADE_HINT = 'Use a pre-made label to try the scanner'

export interface StatusMessage {
  readonly tone: 'neutral' | 'error'
  readonly title: string
  readonly detail: string
  /** Show the "skip the wait" button (Requirement 20.8). */
  readonly skip: boolean
}

/**
 * The status message for a state. `pending` is what the health gate says about the pending
 * request (healthGate.ts), or null when nothing is pending.
 */
export function statusMessage(
  state: CreateScreenState,
  pending: PendingStatus | null,
  hasServerUrl: boolean,
): StatusMessage | null {
  switch (state.kind) {
    case 'idle':
    case 'working':
      if (pending === null) return null
      if (pending.kind === 'waking-up') return { tone: 'neutral', title: pending.title, detail: pending.detail, skip: true }
      return { tone: 'neutral', title: pending.text, detail: '', skip: false }
    case 'too-plain':
      return { tone: 'neutral', title: TOO_PLAIN_TITLE, detail: TOO_PLAIN_HINT, skip: false }
    case 'error':
      return { tone: 'error', title: state.message, detail: '', skip: false }
    case 'unreachable':
      return { tone: 'neutral', title: hasServerUrl ? UNREACHABLE_TITLE : NO_SERVER_TITLE, detail: PRE_MADE_HINT, skip: false }
    case 'result':
      return null
  }
}
