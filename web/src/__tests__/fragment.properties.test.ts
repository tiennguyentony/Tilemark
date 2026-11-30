// Feature: create-label, Property 17: Fragment round-trips
// **Validates: Requirements 18.2**
// Feature: create-label, Property 18: the Fragment parser is total
// **Validates: Requirements 18.5**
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

/** True when `text` has no lone surrogate (every UTF-16 surrogate is part of a pair). */
function isWellFormed(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i)
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = text.charCodeAt(i + 1)
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false
      i++
    } else if (unit >= 0xdc00 && unit <= 0xdfff) {
      return false
    }
  }
  return true
}

/** Percent escapes, well-formed and malformed: bad hex, truncated, overlong, lone-surrogate UTF-8. */
const percentEscape = fc.oneof(
  fc.integer({ min: 0, max: 255 }).map((b) => `%${b.toString(16).padStart(2, '0')}`),
  fc.constantFrom('%', '%%', '%4', '%G1', '%zz', '%E4%B8', '%C0%80', '%ED%A0%80', '%F4%90%80%80', '%FF', '%80', '%25'),
)

/** Single UTF-16 code units, lone surrogates included. */
const codeUnit = fc.integer({ min: 0, max: 0xffff }).map((u) => String.fromCharCode(u))

/** Text pieces that Fragments are made of, plus arbitrary units and escapes. */
const piece = fc.oneof(
  fc.constantFrom('#', '&', '=', 'id', 'name', 'id=', 'name=', '1', '0', '01', '+1', ' ', '4294967295', '4294967296'),
  percentEscape,
  codeUnit,
  fc.string({ unit: 'binary-ascii', maxLength: 4 }),
)

/** Strings shaped like Fragments: `id=` and `name=` pairs whose values hold arbitrary pieces. */
const fragmentLike = fc
  .tuple(
    fc.boolean(),
    fc.array(
      fc.tuple(fc.constantFrom('id', 'name', 'x', ''), fc.array(piece, { maxLength: 12 }).map((p) => p.join(''))),
      { maxLength: 4 },
    ),
  )
  .map(([hash, pairs]) => (hash ? '#' : '') + pairs.map(([k, v]) => `${k}=${v}`).join('&'))

/** Strings with a valid id and a name made of arbitrary pieces, so the name check is reached often. */
const validIdArbitraryName = fc
  .tuple(productId, fc.array(fc.oneof(piece, codeUnit, percentEscape), { minLength: 0, maxLength: 70 }))
  .map(([id, parts]) => `#id=${id}&name=${parts.join('')}`)

const anyHash = fc.oneof(
  fc.string(),
  fc.string({ unit: 'binary' }),
  fc.string({ unit: codeUnit }),
  fc.array(piece, { maxLength: 30 }).map((p) => p.join('')),
  fragmentLike,
  validIdArbitraryName,
)

describe('Feature: create-label, Property 18: the Fragment parser is total', () => {
  it('parseFragment never throws and returns null or a valid { id, name }', () => {
    fc.assert(
      fc.property(anyHash, (hash) => {
        let result: ReturnType<typeof parseFragment> | undefined
        expect(() => {
          result = parseFragment(hash)
        }).not.toThrow()
        if (result === null) return
        expect(result).toBeTypeOf('object')
        expect(Object.keys(result!).sort()).toEqual(['id', 'name'])
        const { id, name } = result!
        expect(Number.isInteger(id)).toBe(true)
        expect(id).toBeGreaterThanOrEqual(1)
        expect(id).toBeLessThanOrEqual(FRAGMENT_MAX_ID)
        expect(typeof name).toBe('string')
        expect([...name].length).toBeGreaterThanOrEqual(1)
        expect([...name].length).toBeLessThanOrEqual(FRAGMENT_MAX_NAME_LENGTH)
        expect(isWellFormed(name)).toBe(true)
      }),
      { numRuns: 1000, seed: FC_SEED + 1 },
    )
  })
})
