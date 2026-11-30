// Feature: create-label, Property 17: Fragment round-trips
// **Validates: Requirements 18.2**
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { FRAGMENT_MAX_ID, FRAGMENT_MAX_NAME_LENGTH, formatFragment, parseFragment } from '../fragment'
import { MAX_PRODUCT_NAME_LENGTH } from '../ui/create/config'

const FC_SEED = 0x17f
const NUM_RUNS = 300

/** Product_IDs over [1, 2^32 − 1], with both ends drawn often. */
const productId = fc.oneof(
  fc.integer({ min: 1, max: FRAGMENT_MAX_ID }),
  fc.constantFrom(1, 2, 1001, 1002, 1003, FRAGMENT_MAX_ID - 1, FRAGMENT_MAX_ID),
)

/**
 * One code point per unit: characters that are special in a Fragment or in percent-encoding,
 * printable ASCII, and any well-formed code point (astral included, no lone surrogates).
 */
const codePoint = fc.oneof(
  fc.constantFrom('&', '=', '#', '%', '+', ' ', '?', '/', 'é', '😀', '中', '\u00a0', '\t'),
  fc.string({ unit: 'binary-ascii', minLength: 1, maxLength: 1 }),
  fc.string({ unit: 'binary', minLength: 1, maxLength: 1 }),
)

/**
 * Product_Names of 1 to 60 code points. Leading and trailing spaces are in scope: the create
 * screen trims before formatting, but the Fragment_Codec does not trim, so it must keep them.
 */
const productName = fc.array(codePoint, { minLength: 1, maxLength: FRAGMENT_MAX_NAME_LENGTH }).map((cps) => cps.join(''))

describe('Feature: create-label, Property 17: Fragment round-trips', () => {
  it('uses the same name limit as the create screen', () => {
    expect(FRAGMENT_MAX_NAME_LENGTH).toBe(MAX_PRODUCT_NAME_LENGTH)
  })

  it('parseFragment(formatFragment(id, name)) returns the same id and name', () => {
    fc.assert(
      fc.property(productId, productName, (id, name) => {
        expect([...name].length).toBeGreaterThanOrEqual(1)
        expect([...name].length).toBeLessThanOrEqual(FRAGMENT_MAX_NAME_LENGTH)
        const fragment = formatFragment(id, name)
        expect(parseFragment(fragment)).toEqual({ id, name })
        // The same Fragment without its leading '#' parses the same.
        expect(parseFragment(fragment.slice(1))).toEqual({ id, name })
      }),
      { numRuns: NUM_RUNS, seed: FC_SEED },
    )
  })
})
