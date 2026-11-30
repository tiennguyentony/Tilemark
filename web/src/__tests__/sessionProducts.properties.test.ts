// Feature: create-label, Property 19: the Fragment only adds to the scanner catalog and never adds the Reserved_ID
// **Validates: Requirements 19.1, 19.2, 19.3, 19.4, 19.5**
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { PRODUCTS, SCANNER_CONFIGURATION, type Product } from '../config'
import { FRAGMENT_MAX_ID, FRAGMENT_MAX_NAME_LENGTH, formatFragment, parseFragment } from '../fragment'
import { createScanner } from '../scanner/scanner'
import { sessionProducts, type SessionProductsBase } from '../sessionProducts'

const FC_SEED = 0x19
const NUM_RUNS = 300
const RESERVED_ID = 0

const sorted = (ids: Iterable<number>) => [...ids].sort((a, b) => a - b)

/** Product_IDs, with the Reserved_ID, small IDs (so base and Fragment IDs collide) and both ends. */
const anyId = fc.oneof(
  fc.constant(RESERVED_ID),
  fc.integer({ min: 1, max: 20 }),
  fc.constantFrom(1001, 1002, 1003, FRAGMENT_MAX_ID),
  fc.integer({ min: 1, max: FRAGMENT_MAX_ID }),
)

const name = fc.string({ minLength: 1, maxLength: FRAGMENT_MAX_NAME_LENGTH }).filter((s) => {
  const n = [...s].length
  return n >= 1 && n <= FRAGMENT_MAX_NAME_LENGTH
})

/**
 * Base Scanner_Configurations: products (duplicate IDs allowed) and a catalog made of some of
 * their IDs plus extra IDs, often including the Reserved_ID.
 */
const base: fc.Arbitrary<SessionProductsBase> = fc
  .tuple(
    fc.array(fc.record({ id: anyId, name }), { maxLength: 6 }),
    fc.array(anyId, { maxLength: 6 }),
    fc.boolean(),
    fc.constantFrom(2 as const, 3 as const),
  )
  .map(([products, extra, withReserved, confirmationCount]) => {
    const ids = [...products.map((p) => p.id), ...extra]
    if (withReserved) ids.push(RESERVED_ID)
    return {
      products: products as readonly Product[],
      configuration: { productCatalog: new Set(ids) as ReadonlySet<number>, confirmationCount },
    }
  })

/** Hashes: valid Fragments, Fragments for the Reserved_ID or out-of-range IDs, and arbitrary strings. */
function hashFor(b: SessionProductsBase): fc.Arbitrary<string> {
  const baseIds = [...b.configuration.productCatalog, ...b.products.map((p) => p.id)].filter((id) => id !== RESERVED_ID)
  const validId = baseIds.length
    ? fc.oneof(fc.constantFrom(...baseIds), fc.integer({ min: 1, max: FRAGMENT_MAX_ID }))
    : fc.integer({ min: 1, max: FRAGMENT_MAX_ID })
  return fc.oneof(
    fc.tuple(validId, name).map(([id, n]) => formatFragment(id, n)),
    fc.tuple(fc.constantFrom('0', '00', '01', '-1', '+1', '4294967296', ''), name).map(
      ([id, n]) => `#id=${id}&name=${encodeURIComponent(n)}`,
    ),
    fc.constantFrom('', '#', '#id=12', '#name=x', 'garbage%', '#id=5&name=%E4'),
    fc.string(),
  )
}

const baseAndHash = base.chain((b) => fc.tuple(fc.constant(b), hashFor(b)))

/** A deep snapshot of a base, to check that sessionProducts does not mutate it. */
function snapshot(b: SessionProductsBase) {
  return {
    products: b.products.map((p) => ({ id: p.id, name: p.name })),
    catalog: [...b.configuration.productCatalog],
    confirmationCount: b.configuration.confirmationCount,
  }
}

describe('Feature: create-label, Property 19: the Fragment only adds to the scanner catalog and never adds the Reserved_ID', () => {
  it('the session catalog is the base catalog plus the parsed ID, minus the Reserved_ID', () => {
    fc.assert(
      fc.property(baseAndHash, ([b, hash]) => {
        const before = snapshot(b)
        const catalogObject = b.configuration.productCatalog
        const session = sessionProducts(hash, b)
        const parsed = parseFragment(hash)
        const catalog = session.configuration.productCatalog

        // The base is not mutated (same objects, same contents).
        expect(snapshot(b)).toEqual(before)
        expect(b.configuration.productCatalog).toBe(catalogObject)

        // 19.4: never the Reserved_ID.
        expect(catalog.has(RESERVED_ID)).toBe(false)
        // 19.3: every base ID except the Reserved_ID stays.
        for (const id of before.catalog) if (id !== RESERVED_ID) expect(catalog.has(id)).toBe(true)

        const expected = new Set(before.catalog)
        expected.delete(RESERVED_ID)
        if (parsed === null) {
          // 19.2: exactly the base catalog when the Fragment does not parse.
          expect(session.fragmentProduct).toBeNull()
        } else {
          // 19.1: the parsed ID is added, and only it.
          expected.add(parsed.id)
          expect(session.fragmentProduct).toEqual(parsed)
          const baseProduct = before.products.find((p) => p.id === parsed.id)
          expect(session.nameOf(parsed.id)).toBe(baseProduct ? baseProduct.name : parsed.name)
        }
        expect(sorted(catalog)).toEqual(sorted(expected))

        // 19.1: base product names win (first match, as in productName).
        for (const p of before.products) {
          expect(session.nameOf(p.id)).toBe(before.products.find((q) => q.id === p.id)!.name)
        }

        // 19.5: the Confirmation_Count is the base's.
        expect(session.configuration.confirmationCount).toBe(before.confirmationCount)
      }),
      { numRuns: NUM_RUNS, seed: FC_SEED },
    )
  })

  it('a Scanner reports a Fragment ID only after Confirmation_Count consecutive reads', () => {
    fc.assert(
      fc.property(baseAndHash, ([b, hash]) => {
        const parsed = parseFragment(hash)
        fc.pre(parsed !== null)
        const { id } = parsed!
        const n = b.configuration.confirmationCount
        const scanner = createScanner(sessionProducts(hash, b).configuration)
        for (let i = 1; i < n; i++) expect(scanner.push({ id, correctedBits: 0 })).toBeNull()
        expect(scanner.push({ id, correctedBits: 0 })).toBe(id)
        // A failed attempt breaks the run; the count starts again.
        expect(scanner.push(null)).toBeNull()
        for (let i = 1; i < n; i++) expect(scanner.push({ id, correctedBits: 0 })).toBeNull()
        expect(scanner.push({ id, correctedBits: 0 })).toBe(id)
      }),
      { numRuns: NUM_RUNS, seed: FC_SEED + 1 },
    )
  })

  it('with the app base, a Fragment ID is confirmed on the second consecutive Decode_Result', () => {
    const before = { catalog: sorted(SCANNER_CONFIGURATION.productCatalog), products: PRODUCTS.map((p) => ({ ...p })) }
    fc.assert(
      fc.property(fc.integer({ min: 1, max: FRAGMENT_MAX_ID }), name, fc.integer({ min: 1, max: FRAGMENT_MAX_ID }), (id, n, other) => {
        fc.pre(other !== id)
        const session = sessionProducts(formatFragment(id, n))
        const scanner = createScanner(session.configuration)
        expect(scanner.push({ id, correctedBits: 0 })).toBeNull()
        expect(scanner.push({ id, correctedBits: 0 })).toBe(id)
        // An interrupting different read resets the run.
        const fresh = createScanner(session.configuration)
        expect(fresh.push({ id, correctedBits: 0 })).toBeNull()
        fresh.push({ id: other, correctedBits: 0 })
        expect(fresh.push({ id, correctedBits: 0 })).toBeNull()
        expect(fresh.push({ id, correctedBits: 0 })).toBe(id)
      }),
      { numRuns: NUM_RUNS, seed: FC_SEED + 2 },
    )
    expect(sorted(SCANNER_CONFIGURATION.productCatalog)).toEqual(before.catalog)
    expect(PRODUCTS.map((p) => ({ ...p }))).toEqual(before.products)
  })
})
