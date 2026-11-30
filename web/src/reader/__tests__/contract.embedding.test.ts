// create-label Requirements 1.6, 1.7: the optional `embedding` block of contract.json.
// Both contract.json files are committed under web/public/models/, so this runs in `npm test`.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseContract } from '../contract'
import { WEB_DIR } from './fixtures'

function contractJson(bundleId: string): Record<string, any> {
  return JSON.parse(readFileSync(join(WEB_DIR, 'public', 'models', bundleId, 'contract.json'), 'utf8'))
}

describe('contract.json embedding block (create-label 1.6, 1.7)', () => {
  it('1.6: 20261129-0c5d0ac gives px_per_mm 7.68, print_dpi 195.072, tile_mm 50', () => {
    const c = parseContract(contractJson('20261129-0c5d0ac'))
    expect(c.embedding).toEqual({ pxPerMm: 7.68, printDpi: 195.072, tileMm: 50 })
  })

  it('1.6: 20261126-ba0ab4d has no embedding block and gives null', () => {
    const json = contractJson('20261126-ba0ab4d')
    expect(json.embedding).toBeUndefined()
    expect(parseContract(json).embedding).toBeNull()
  })

  const altered: [string, (e: Record<string, any>) => void, RegExp][] = [
    ['a missing print_dpi', (e) => delete e.print_dpi, /embedding\.print_dpi/],
    ['px_per_mm 7 (7 × 50 ≠ TILE_PX)', (e) => (e.px_per_mm = 7), /embedding\.px_per_mm/],
    ['px_per_mm 0', (e) => (e.px_per_mm = 0), /embedding\.px_per_mm/],
    ['a negative print_dpi', (e) => (e.print_dpi = -195.072), /embedding\.print_dpi/],
    ['tile_mm 0', (e) => (e.tile_mm = 0), /embedding\.tile_mm/],
    ['a negative tile_mm', (e) => (e.tile_mm = -50), /embedding\.tile_mm/],
  ]
  it.each(altered)('1.7: rejects %s, naming the field', (_name, change, field) => {
    const json = structuredClone(contractJson('20261129-0c5d0ac'))
    change(json.embedding)
    expect(() => parseContract(json)).toThrow(field)
  })

  it('1.7: rejects an embedding that is not an object', () => {
    const json = structuredClone(contractJson('20261129-0c5d0ac'))
    json.embedding = 'none'
    expect(() => parseContract(json)).toThrow(/embedding/)
  })
})
