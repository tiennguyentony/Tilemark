/**
 * Product_ID choice for a Create_Attempt (create-label task 17.2, Requirement 14).
 * Pure apart from `cryptoU32`, which reads `crypto.getRandomValues`. No DOM.
 */
import { encodeMessage } from '../../codec/message'
import { PRE_MADE_IDS } from './config'

/** Product_ID 0 is never assigned to a product (`/docs/message-format.md`). */
export const RESERVED_ID = 0

const MAX_U32 = 0xffffffff

/** One random unsigned 32-bit value from `crypto.getRandomValues` (Requirement 14.1). */
export function cryptoU32(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]
}

/** True when `id` may be given to a created label: not the Reserved_ID, not a Pre_Made_ID. */
export function isAllowedProductId(id: number): boolean {
  return id !== RESERVED_ID && !PRE_MADE_IDS.includes(id)
}

/**
 * Draws values from `nextU32` until one is not the Reserved_ID or a Pre_Made_ID, and returns
 * that value unchanged (Requirements 14.2 to 14.4). Throws a RangeError if `nextU32` returns
 * anything other than an integer in [0, 2^32 - 1].
 */
export function pickProductId(nextU32: () => number = cryptoU32): number {
  for (;;) {
    const value = nextU32()
    if (!Number.isInteger(value) || value < 0 || value > MAX_U32) {
      throw new RangeError(`pickProductId: expected an unsigned 32-bit integer, got ${String(value)}`)
    }
    if (isAllowedProductId(value)) return value
  }
}

/** The Message_Bits for `id`, built only by the Message_Codec's `encodeMessage` (Requirement 14.5). */
export function messageBitsFor(id: number): Uint8Array {
  return encodeMessage(id)
}
