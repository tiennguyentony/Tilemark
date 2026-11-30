// create-label Requirements 13.5, 13.12, 16.2, 16.3: reading the Whole_Tiles of a label image.
// The contract files are committed under web/public/models/, so this runs in `npm test`.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { encodeMessage } from '../../codec/message'
import { parseContract } from '../contract'
import { cropTile, readWholeTiles, wholeTileOrigins, wholeTilePixels } from '../labelImage'
import { LABEL_LAYOUT } from '../layout'
import type { RgbaFrame } from '../types'
import { WEB_DIR } from './fixtures'

const contract = (bundleId: string) =>
  parseContract(JSON.parse(readFileSync(join(WEB_DIR, 'public', 'models', bundleId, 'contract.json'), 'utf8')))

/** An 876 × 1144 label (114 × 149 mm at 7.68 px/mm) whose pixel (x, y) has red x % 256 and green y % 256. */
function label(): RgbaFrame {
  const width = 876
  const height = 1144
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4
      data[p] = x % 256
      data[p + 1] = y % 256
      data[p + 3] = 255
    }
  }
  return { width, height, data }
}

const logitsFor = (id: number) => Float32Array.from(encodeMessage(id), (b) => (b ? 2 : -2))

describe('labelImage (create-label 13.5, 16.3)', () => {
  it('wholeTilePixels gives (169, 169) and (169, 553) for the Label_Layout', () => {
    expect(wholeTilePixels(LABEL_LAYOUT, 7.68)).toEqual([
      { row: 0, col: 0, x: 169, y: 169 },
      { row: 1, col: 0, x: 169, y: 553 },
    ])
  })

  it('wholeTileOrigins gives the same two origins for the Label_Layout artwork rectangle', () => {
    expect(wholeTileOrigins({ x: 169, y: 169, w: 538, h: 806 }, 384)).toEqual([[169, 169], [169, 553]])
    expect(wholeTileOrigins({ x: 0, y: 0, w: 800, h: 400 }, 384)).toEqual([[0, 0], [384, 0]])
    expect(wholeTileOrigins({ x: 0, y: 0, w: 383, h: 1000 }, 384)).toEqual([])
  })

  it('cropTile copies the square and throws when it leaves the label', () => {
    const l = label()
    const t = cropTile(l, 169, 553, 384)
    expect([t.width, t.height, t.data.length]).toEqual([384, 384, 384 * 384 * 4])
    expect([t.data[0], t.data[1]]).toEqual([169, 553 % 256])
    const last = (383 * 384 + 383) * 4
    expect([t.data[last], t.data[last + 1]]).toEqual([(169 + 383) % 256, (553 + 383) % 256])
    expect(() => cropTile(l, 493, 0, 384)).toThrow(/leaves/)
    expect(() => cropTile(l, 0, 761, 384)).toThrow(/leaves/)
    expect(() => cropTile(l, -1, 0, 384)).toThrow(/leaves/)
    expect(() => cropTile(l, 492, 760, 384)).not.toThrow()
  })

  it('readWholeTiles reads each Whole_Tile once, decodes each, then decodes the mean', async () => {
    const c = contract('20261129-0c5d0ac')
    const seen: number[] = []
    // Stand-in reader: logits of ID 1001 for the tile whose top-left green is 169, logits of 1002 otherwise,
    // so the per-tile results show which square each run was given.
    const runReader = async (input: Float32Array) => {
      expect(input.length).toBe(3 * 384 * 384)
      const green = Math.round(input[384 * 384] * 255)
      seen.push(green)
      return green === 169 ? logitsFor(1001) : logitsFor(1002).map((v) => v / 4)
    }
    let clock = 0
    const read = await readWholeTiles(label(), { contract: c, runReader, now: () => (clock += 5) })
    expect(seen).toEqual([169, 553 % 256])
    expect(read.tiles.map((t) => [t.row, t.col, t.x, t.y, t.result?.id, t.ms])).toEqual([
      [0, 0, 169, 169, 1001, 5],
      [1, 0, 169, 553, 1002, 5],
    ])
    // The mean is dominated by tile 0's larger logits.
    expect(read.result?.id).toBe(1001)
    expect(Array.from(read.bits)).toEqual(Array.from(encodeMessage(1001)))
  })

  it('readWholeTiles requires the embedding block', async () => {
    const c = contract('20261126-ba0ab4d')
    await expect(readWholeTiles(label(), { contract: c, runReader: async () => logitsFor(1) })).rejects.toThrow(/embedding/)
  })
})
