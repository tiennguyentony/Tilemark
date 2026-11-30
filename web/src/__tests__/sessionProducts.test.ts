// create-label task 18.5: examples for sessionProducts (Requirements 19.1 to 19.6).
// The property test (Property 19) is task 18.6.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PRODUCTS, SCANNER_CONFIGURATION, productName } from '../config'
import { createScanner } from '../scanner/scanner'
import { sessionProducts } from '../sessionProducts'

const baseIds = [...SCANNER_CONFIGURATION.productCatalog].sort((a, b) => a - b)
const sorted = (set: ReadonlySet<number>) => [...set].sort((a, b) => a - b)

describe('sessionProducts', () => {
  it('adds the Fragment ID and its name', () => {
    const session = sessionProducts('#id=424242&name=My%20tea')
    expect(sorted(session.configuration.productCatalog)).toEqual([...baseIds, 424242].sort((a, b) => a - b))
    expect(session.configuration.confirmationCount).toBe(SCANNER_CONFIGURATION.confirmationCount)
    expect(session.fragmentProduct).toEqual({ id: 424242, name: 'My tea' })
    expect(session.nameOf(424242)).toBe('My tea')
    for (const p of PRODUCTS) expect(session.nameOf(p.id)).toBe(productName(p.id))
    expect(session.nameOf(5)).toBeUndefined()
  })

  it('keeps exactly the base catalog for no Fragment or an invalid one', () => {
    for (const hash of ['', '#', '#id=0&name=x', '#id=12', 'garbage%']) {
      const session = sessionProducts(hash)
      expect(sorted(session.configuration.productCatalog)).toEqual(baseIds)
      expect(session.fragmentProduct).toBeNull()
    }
  })

  it('lets a config.ts name win over the Fragment name', () => {
    const id = PRODUCTS[0].id
    const session = sessionProducts(`#id=${id}&name=Other`)
    expect(session.nameOf(id)).toBe(productName(id))
    expect(session.fragmentProduct).toEqual({ id, name: 'Other' })
    expect(sorted(session.configuration.productCatalog)).toEqual(baseIds)
  })

  it('removes the Reserved_ID from a base catalog', () => {
    const base = {
      products: [{ id: 7, name: 'Seven' }],
      configuration: { productCatalog: new Set([0, 7]) as ReadonlySet<number>, confirmationCount: 3 as const },
    }
    const session = sessionProducts('#id=9&name=Nine', base)
    expect(sorted(session.configuration.productCatalog)).toEqual([7, 9])
    expect(session.configuration.confirmationCount).toBe(3)
    expect(session.nameOf(7)).toBe('Seven')
    expect(session.nameOf(9)).toBe('Nine')
  })

  it('is frozen and leaves the base configuration unchanged', () => {
    const session = sessionProducts('#id=424242&name=x')
    expect(Object.isFrozen(session)).toBe(true)
    expect(Object.isFrozen(session.configuration)).toBe(true)
    expect(Object.isFrozen(session.fragmentProduct)).toBe(true)
    expect(SCANNER_CONFIGURATION.productCatalog.has(424242)).toBe(false)
  })

  it('a Scanner confirms the Fragment ID on the second consecutive read', () => {
    const scanner = createScanner(sessionProducts('#id=424242&name=x').configuration)
    expect(scanner.push({ id: 424242, correctedBits: 0 })).toBeNull()
    expect(scanner.push({ id: 424242, correctedBits: 0 })).toBe(424242)
  })

  it('imports only ./config and ./fragment and uses no storage API', () => {
    const src = readFileSync(new URL('../sessionProducts.ts', import.meta.url), 'utf8')
    const specs = [...src.matchAll(/from\s*['"]([^'"]+)['"]/g)].map((m) => m[1])
    expect(specs).toEqual(['./config', './fragment'])
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    for (const word of ['localStorage', 'sessionStorage', 'indexedDB', 'document', 'window']) {
      expect(code.includes(word), word).toBe(false)
    }
  })
})
