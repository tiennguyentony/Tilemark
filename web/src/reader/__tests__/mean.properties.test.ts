// Feature: create-label, Property 11: averaging two tiles is order-independent
// **Validates: Requirements 13.6**
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { logitsToBits, meanOf } from '../logitWindow'

const FC_SEED = 0x11ea7
const MESSAGE_BITS = 64 // frozen (contract.json message_bits)
const NEAR_ZERO = Math.fround(1e-6)

/** One float32 logit: finite, with extra weight on values near 0 (and on ±0 itself). */
const logit = fc.oneof(
  fc.float({ noNaN: true, noDefaultInfinity: true }),
  fc.float({ min: -NEAR_ZERO, max: NEAR_ZERO, noNaN: true }),
  fc.constantFrom(0, -0, Math.fround(1.4e-45), -Math.fround(1.4e-45)),
)
const tileLogits = fc.array(logit, { minLength: MESSAGE_BITS, maxLength: MESSAGE_BITS }).map((v) => Float32Array.from(v))

describe('Feature: create-label, Property 11: averaging two tiles is order-independent', () => {
  it('meanOf([a, b]) equals meanOf([b, a]) exactly, and logitsToBits gives the same bits', () => {
    fc.assert(
      fc.property(tileLogits, tileLogits, (a, b) => {
        const ab = meanOf([a, b])
        const ba = meanOf([b, a])
        expect(ab.length).toBe(MESSAGE_BITS)
        expect(ba.length).toBe(MESSAGE_BITS)
        for (let i = 0; i < MESSAGE_BITS; i++) {
          if (!Object.is(ab[i], ba[i])) throw new Error(`logit ${i}: ${ab[i]} vs ${ba[i]}`)
        }
        expect(Array.from(logitsToBits(ab))).toEqual(Array.from(logitsToBits(ba)))
      }),
      { numRuns: 200, seed: FC_SEED },
    )
  })
})
