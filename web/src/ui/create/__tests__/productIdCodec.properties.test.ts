// Feature: create-label, Property 14: chosen Product_ID round-trips through the codec
// **Validates: Requirements 14.6**
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { decodeMessage, MESSAGE_BITS } from '../../../codec/message'
import { messageBitsFor, pickProductId } from '../productId'

const FC_SEED = 0x14d
const NUM_RUNS = 200

const u32 = fc.nat({ max: 0xffffffff })
/** Draws for pickProductId: random 32-bit values mixed with forbidden ones (0, 1001..1003). */
const draw = fc.oneof(u32, fc.constantFrom(0, 1001, 1002, 1003, 1, 1004, 0xffffffff))

describe('Feature: create-label, Property 14: chosen Product_ID round-trips through the codec', () => {
  it('decodeMessage(messageBitsFor(id)) returns the id chosen by pickProductId', () => {
    fc.assert(
      // The draws end with 1, an allowed value, so pickProductId always returns.
      fc.property(fc.array(draw, { maxLength: 20 }), u32, (prefix, tail) => {
        const values = [...prefix, tail, 1]
        let i = 0
        const id = pickProductId(() => values[i++])

        const bits = messageBitsFor(id)
        expect(bits).toBeInstanceOf(Uint8Array)
        expect(bits.length).toBe(MESSAGE_BITS)
        expect(MESSAGE_BITS).toBe(64)
        for (const b of bits) expect(b === 0 || b === 1).toBe(true)

        const decoded = decodeMessage(bits)
        expect(decoded).not.toBeNull()
        expect(decoded?.id).toBe(id)
        expect(decoded?.correctedBits).toBe(0)
      }),
      { numRuns: NUM_RUNS, seed: FC_SEED },
    )
  })
})
