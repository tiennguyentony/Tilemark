// Feature: create-label, Property 13: Product_ID is always allowed and otherwise unchanged
// **Validates: Requirements 14.2, 14.3, 14.4**
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { PRE_MADE_IDS } from '../config'
import { isAllowedProductId, pickProductId, RESERVED_ID } from '../productId'

const FC_SEED = 0x13d
const NUM_RUNS = 200
const FORBIDDEN = [RESERVED_ID, ...PRE_MADE_IDS]

const u32 = fc.nat({ max: 0xffffffff })
const forbidden = fc.constantFrom(...FORBIDDEN)
/** A 32-bit value that is neither the Reserved_ID nor a Pre_Made_ID, with weight on neighbours of them. */
const allowed = fc
  .oneof(u32, fc.constantFrom(1, 1000, 1004, 0xffffffff))
  .filter((v) => !FORBIDDEN.includes(v))

/** A `nextU32` that returns `values` in order and fails the test if pickProductId asks for more. */
function feeder(values: readonly number[]): { next: () => number; used: () => number } {
  let i = 0
  return {
    next: () => {
      if (i >= values.length) throw new Error(`pickProductId drew past the ${values.length} given values`)
      return values[i++]
    },
    used: () => i,
  }
}

describe('Feature: create-label, Property 13: Product_ID is always allowed and otherwise unchanged', () => {
  it('returns the first allowed value of any random 32-bit sequence, never a forbidden one', () => {
    fc.assert(
      fc.property(fc.array(fc.oneof(u32, forbidden), { maxLength: 20 }), allowed, (prefix, last) => {
        const values = [...prefix, last]
        const expectedIndex = values.findIndex((v) => !FORBIDDEN.includes(v))
        const f = feeder(values)
        const id = pickProductId(f.next)
        expect(isAllowedProductId(id)).toBe(true)
        expect(FORBIDDEN).not.toContain(id)
        expect(id).toBe(values[expectedIndex])
        expect(f.used()).toBe(expectedIndex + 1)
      }),
      { numRuns: NUM_RUNS, seed: FC_SEED },
    )
  })

  it('returns an allowed 32-bit value unchanged on the first draw', () => {
    fc.assert(
      fc.property(allowed, (v) => {
        const f = feeder([v])
        expect(pickProductId(f.next)).toBe(v)
        expect(f.used()).toBe(1)
      }),
      { numRuns: NUM_RUNS, seed: FC_SEED },
    )
  })

  it('skips a run of forbidden values and returns the allowed value that follows', () => {
    fc.assert(
      fc.property(fc.array(forbidden, { minLength: 1, maxLength: 20 }), allowed, (prefix, last) => {
        const f = feeder([...prefix, last])
        expect(pickProductId(f.next)).toBe(last)
        expect(f.used()).toBe(prefix.length + 1)
      }),
      { numRuns: NUM_RUNS, seed: FC_SEED },
    )
  })
})
