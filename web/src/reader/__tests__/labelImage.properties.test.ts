// Feature: create-label, Property 15: Whole_Tile selection count and containment
// **Validates: Requirements 16.3, 16.4**
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { wholeTileOrigins, wholeTilePixels } from '../labelImage'
import { LABEL_LAYOUT } from '../layout'

const FC_SEED = 0x7115e15
const TILE_PX = 384 // frozen (contract.json flatten.target_size)
const PX_PER_MM = 7.68 // contract.json embedding.px_per_mm of bundle 20261129-0c5d0ac

describe('Feature: create-label, Property 15: Whole_Tile selection count and containment', () => {
  it('returns floor(w / T) × floor(h / T) distinct origins, each a full T square inside the artwork, row by row', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 2000 }),
        fc.integer({ min: 0, max: 2000 }),
        fc.integer({ min: 1, max: 6000 }),
        fc.integer({ min: 1, max: 6000 }),
        (x, y, w, h) => {
          const origins = wholeTileOrigins({ x, y, w, h }, TILE_PX)
          expect(origins.length).toBe(Math.floor(w / TILE_PX) * Math.floor(h / TILE_PX))
          const seen = new Set<string>()
          let prev: [number, number] | null = null
          for (const [ox, oy] of origins) {
            expect(ox).toBeGreaterThanOrEqual(x)
            expect(oy).toBeGreaterThanOrEqual(y)
            expect(ox + TILE_PX).toBeLessThanOrEqual(x + w)
            expect(oy + TILE_PX).toBeLessThanOrEqual(y + h)
            seen.add(`${ox},${oy}`)
            if (prev !== null) expect(oy > prev[1] || (oy === prev[1] && ox > prev[0])).toBe(true)
            prev = [ox, oy]
          }
          expect(seen.size).toBe(origins.length)
        },
      ),
      { numRuns: 200, seed: FC_SEED },
    )
  })

  it('gives (169, 169) and (169, 553) for the Label_Layout artwork and for wholeTilePixels at 7.68 px/mm', () => {
    const art = {
      x: Math.round(LABEL_LAYOUT.artworkOriginMm[0] * PX_PER_MM),
      y: Math.round(LABEL_LAYOUT.artworkOriginMm[1] * PX_PER_MM),
      w: Math.round(LABEL_LAYOUT.artworkMm[0] * PX_PER_MM),
      h: Math.round(LABEL_LAYOUT.artworkMm[1] * PX_PER_MM),
    }
    expect(art).toEqual({ x: 169, y: 169, w: 538, h: 806 })
    expect(wholeTileOrigins(art, TILE_PX)).toEqual([
      [169, 169],
      [169, 553],
    ])
    expect(wholeTilePixels(LABEL_LAYOUT, PX_PER_MM)).toEqual([
      { row: 0, col: 0, x: 169, y: 169 },
      { row: 1, col: 0, x: 169, y: 553 },
    ])
  })
})
