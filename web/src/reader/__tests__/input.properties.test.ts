// Feature: create-label, Property 10: reader input index mapping
// **Validates: Requirements 13.2, 13.3**
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { imageToInput } from '../flatten'
import type { RgbaFrame } from '../types'

const FC_SEED = 0x1a9e7010
const TILE_PX = 384 // frozen (contract.json flatten.target_size)
const PLANE = TILE_PX * TILE_PX

// mulberry32: a fixed-size random tile from one generated seed, so each case stays fast.
function tileFromSeed(seed: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(PLANE * 4)
  let a = seed >>> 0
  for (let k = 0; k < data.length; k++) {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    data[k] = ((t ^ (t >>> 14)) >>> 0) & 0xff
  }
  return data
}

describe('Feature: create-label, Property 10: reader input index mapping', () => {
  it('puts R, G, B of pixel (row i, column j) at [0][c][i][j] as value / 255 and drops alpha', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffffff }), fc.integer({ min: 0, max: 255 }), (seed, alpha) => {
        const data = tileFromSeed(seed)
        const frame: RgbaFrame = { width: TILE_PX, height: TILE_PX, data }
        const input = imageToInput(frame)
        expect(input).toBeInstanceOf(Float32Array)
        expect(input.length).toBe(3 * PLANE)
        for (let i = 0; i < TILE_PX; i++) {
          for (let j = 0; j < TILE_PX; j++) {
            const p = (i * TILE_PX + j) * 4
            for (let c = 0; c < 3; c++) {
              const got = input[c * PLANE + i * TILE_PX + j]
              if (got !== Math.fround(data[p + c] / 255)) {
                throw new Error(`pixel (${i}, ${j}) channel ${c}: ${got} != ${data[p + c]} / 255`)
              }
            }
          }
        }
        // Alpha dropped: setting every alpha byte to one value leaves the input unchanged.
        const sameRgb = new Uint8ClampedArray(data)
        for (let p = 3; p < sameRgb.length; p += 4) sameRgb[p] = alpha
        const again = imageToInput({ width: TILE_PX, height: TILE_PX, data: sameRgb })
        for (let k = 0; k < input.length; k++) {
          if (again[k] !== input[k]) throw new Error(`alpha ${alpha} changed input[${k}]`)
        }
      }),
      { numRuns: 100, seed: FC_SEED },
    )
  }, 60_000)
})
