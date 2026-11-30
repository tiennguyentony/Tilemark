/**
 * Self_Check (create-label task 19.1, Requirements 16.1 to 16.4 and 16.6): read every Whole_Tile
 * of a Marked_Label on its own and count the tiles that decode to the attempt's Product_ID.
 * Pure: plain pixels in, no DOM, no fetch. The reader comes from the source loadTileReader
 * returned, which exposes `contract` and `runReader`.
 */
import type { ReaderContract } from '../../reader/contract'
import { readWholeTiles, type TileRead } from '../../reader/labelImage'
import { LABEL_LAYOUT, type LabelLayout } from '../../reader/layout'
import type { RgbaFrame, RunReader } from '../../reader/types'
import { parseSelfCheckThreshold } from './config'

/** What the Self_Check needs from the loaded reader source (TileReaderSource satisfies it). */
export interface SelfCheckDeps {
  readonly contract: ReaderContract
  readonly runReader: RunReader
  /** Defaults to LABEL_LAYOUT; tests may pass another layout. */
  readonly layout?: LabelLayout
  /** Clock for the per-tile `ms`; defaults to performance.now. */
  readonly now?: () => number
}

export interface SelfCheckResult {
  /** Whole_Tiles whose own decode is the Product_ID. */
  readonly passed: number
  /** Whole_Tiles read. */
  readonly total: number
  /** passed >= threshold. */
  readonly pass: boolean
  /** Each Whole_Tile's read, with the `ms` of its Reader run. */
  readonly tiles: readonly TileRead[]
}

/**
 * Runs the Self_Check. `threshold` must be an integer in [1, number of Whole_Tiles of the layout]
 * (RangeError otherwise, checked before any Reader run).
 */
export async function selfCheck(
  label: RgbaFrame,
  deps: SelfCheckDeps,
  productId: number,
  threshold: number,
): Promise<SelfCheckResult> {
  const layout = deps.layout ?? LABEL_LAYOUT
  parseSelfCheckThreshold(threshold, layout.wholeTiles.length)
  const read = await readWholeTiles(label, { contract: deps.contract, runReader: deps.runReader, layout, now: deps.now })
  const passed = read.tiles.filter((t) => t.result?.id === productId).length
  return { passed, total: read.tiles.length, pass: passed >= threshold, tiles: read.tiles }
}
