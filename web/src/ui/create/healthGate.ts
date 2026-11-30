/**
 * Health gate (create-label task 19.3, design D12, Decision 4, Requirements 16.9, 20.2, 20.12).
 * Records whether the page is Health_Confirmed (a Health_Endpoint 200 has arrived since the page
 * opened) and says what a pending request to the Label_Server shows. Pure: no DOM, no timers;
 * the caller says whether the request has been pending longer than WAKING_UP_AFTER_MS
 * (labelClient's `onSlow`).
 *
 * - Not yet Health_Confirmed, pending longer than 2 s: "waking up", with the reason and the
 *   "skip the wait" offer of the Pre_Made_Labels (20.2, 20.8).
 * - A Label_Request otherwise, and always once Health_Confirmed:
 *   "Making your label (attempt k of 3)" (16.9, 20.12).
 */

export const WAKING_UP_TITLE = 'The label server is waking up'
export const WAKING_UP_DETAIL = 'It starts on demand, which can take a little while'
export const SKIP_THE_WAIT = 'Skip the wait'
export const CHECKING_SERVER = 'Checking the label server'

/** "Making your label (attempt k of n)". */
export function makingLabelText(attempt: number, of: number): string {
  return `Making your label (attempt ${attempt} of ${of})`
}

export type PendingRequest =
  | { kind: 'health' }
  | { kind: 'label'; attempt: number; of: number }

export type PendingStatus =
  | { kind: 'checking'; text: string }
  | { kind: 'waking-up'; title: string; detail: string; skip: string }
  | { kind: 'making'; attempt: number; of: number; text: string }

export interface HealthGate {
  /** True once a Health_Endpoint 200 has arrived on this page. Never goes back to false. */
  readonly confirmed: boolean
  /** Call when the Health_Endpoint answers 200. */
  confirm(): void
  /** What a pending request shows; `slow` is true once it has been pending for WAKING_UP_AFTER_MS. */
  status(pending: PendingRequest, slow: boolean): PendingStatus
}

/** The status of a pending request for a given Health_Confirmed state. */
export function pendingStatus(confirmed: boolean, pending: PendingRequest, slow: boolean): PendingStatus {
  if (!confirmed && slow) {
    return { kind: 'waking-up', title: WAKING_UP_TITLE, detail: WAKING_UP_DETAIL, skip: SKIP_THE_WAIT }
  }
  if (pending.kind === 'label') {
    return { kind: 'making', attempt: pending.attempt, of: pending.of, text: makingLabelText(pending.attempt, pending.of) }
  }
  return { kind: 'checking', text: CHECKING_SERVER }
}

/** One gate per page visit; starts not Health_Confirmed. */
export function createHealthGate(): HealthGate {
  let confirmed = false
  return {
    get confirmed() {
      return confirmed
    },
    confirm() {
      confirmed = true
    },
    status(pending, slow) {
      return pendingStatus(confirmed, pending, slow)
    },
  }
}
