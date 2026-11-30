/**
 * Read the Whole_Tiles of a label image directly at TILE_PX (create-label Requirements 13.5, 16.1 to 16.4).
 * The label image is the Marked_Label as decoded 8-bit RGBA pixels at PX_PER_MM, so each Whole_Tile is
 * an axis-aligned TILE_PX square: no tags, no homography. Pure: plain pixels in, no DOM or camera.
 */
import { decodeMessage, type DecodeResult } from '../codec/message'
import type { ReaderContract } from './contract'
import { imageToInput } from './flatten'
import { LABEL_LAYOUT, type LabelLayout } from './layout'
import { logitsToBits, meanOf } from './logitWindow'
import type { RgbaFrame, RunReader } from './types'

/** Label-pixel origin of each Whole_Tile of `layout`, in its wholeTiles order: (round(x × pxPerMm), round(y × pxPerMm)). */
export function wholeTilePixels(layout: LabelLayout, pxPerMm: number): Array<{ row: number; col: number; x: number; y: number }> {
  return layout.wholeTiles.map((t) => ({ row: t.row, col: t.col, x: Math.round(t.x * pxPerMm), y: Math.round(t.y * pxPerMm) }))
}

/** Origins of the floor(w / T) × floor(h / T) tilePx squares fully inside the artwork rectangle, row by row. */
export function wholeTileOrigins(art: { x: number; y: number; w: number; h: number }, tilePx: number): Array<[number, number]> {
  const cols = Math.floor(art.w / tilePx)
  const rows = Math.floor(art.h / tilePx)
  const out: Array<[number, number]> = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) out.push([art.x + c * tilePx, art.y + r * tilePx])
  }
  return out
}

/** The size × size square of `label` with top-left pixel (x, y). Throws when the square leaves the label. */
export function cropTile(label: RgbaFrame, x: number, y: number, size: number): RgbaFrame {
  if (![x, y, size].every(Number.isInteger) || size < 1) {
    throw new RangeError(`cropTile: x, y and size must be integers and size at least 1, got x ${x}, y ${y}, size ${size}`)
  }
  if (x < 0 || y < 0 || x + size > label.width || y + size > label.height) {
    throw new RangeError(`cropTile: the ${size} px square at (${x}, ${y}) leaves the ${label.width} × ${label.height} label`)
  }
  const data = new Uint8ClampedArray(size * size * 4)
  const rowBytes = size * 4
  for (let i = 0; i < size; i++) {
    const start = ((y + i) * label.width + x) * 4
    data.set(label.data.subarray(start, start + rowBytes), i * rowBytes)
  }
  return { width: size, height: size, data }
}

/** One Whole_Tile read on its own, with the time of its Reader run. */
export interface TileRead {
  row: number
  col: number
  x: number
  y: number
  logits: Float32Array
  bits: Uint8Array
  result: DecodeResult
  ms: number
}

/** Every Whole_Tile read on its own, plus the decode of their mean logits. */
export interface LabelRead {
  tiles: TileRead[]
  logits: Float32Array
  bits: Uint8Array
  result: DecodeResult
}

/**
 * Read each Whole_Tile of `label` with one Reader run, decode each on its own, then decode the
 * mean of their logits. Requires the contract's `embedding` block (PX_PER_MM).
 */
export async function readWholeTiles(
  label: RgbaFrame,
  o: { contract: ReaderContract; runReader: RunReader; layout?: LabelLayout; now?: () => number },
): Promise<LabelRead> {
  const { contract, runReader } = o
  if (contract.embedding === null) {
    throw new Error(`readWholeTiles: contract ${contract.bundleId} has no embedding block (embedding.px_per_mm is needed)`)
  }
  const layout = o.layout ?? LABEL_LAYOUT
  const now = o.now ?? (() => globalThis.performance.now())
  const tiles: TileRead[] = []
  for (const t of wholeTilePixels(layout, contract.embedding.pxPerMm)) {
    const input = imageToInput(cropTile(label, t.x, t.y, contract.tilePx))
    const start = now()
    const logits = await runReader(input)
    const ms = now() - start
    const bits = logitsToBits(logits)
    tiles.push({ ...t, logits, bits, result: decodeMessage(bits), ms })
  }
  if (tiles.length === 0) throw new Error('readWholeTiles: the layout has no Whole_Tiles')
  const logits = meanOf(tiles.map((t) => t.logits))
  const bits = logitsToBits(logits)
  return { tiles, logits, bits, result: decodeMessage(bits) }
}
