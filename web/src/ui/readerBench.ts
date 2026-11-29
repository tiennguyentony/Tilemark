/**
 * Reader_Benchmark section of the Measure_Page (create-label task 6.4, Requirement 24.5, Decision 16).
 *
 * Loads master's reader with loadTileReader, reads Whole_Tile (row 0, column 0) of the committed
 * Pre_Made_Label 1001 (R9: the bundle's fixtures/ are not deployed), converts it once with
 * imageToInput, then runs source.runReader 20 times on that input and shows the times and Run_Stats.
 * Needs no camera. Every URL goes through modelUrl and premadeUrl, so it works on GitHub Pages under
 * /ShadowCode/ and on Vercel at / (Decision 21).
 *
 * ONNX Runtime Web is imported only when a button is pressed, so the camera and ruler parts of the
 * page load as before and this module's pure part (benchLines) runs in Vitest under Node.
 */
import { decodeMessage, type DecodeResult } from '../codec/message'
import type { ExecutionProvider, TileReaderSource } from '../reader/browser'
import { imageToInput } from '../reader/flatten'
import { cropTile, wholeTilePixels } from '../reader/labelImage'
import { LABEL_LAYOUT } from '../reader/layout'
import { logitsToBits } from '../reader/logitWindow'
import type { RgbaFrame } from '../reader/types'
import { benchStats, type BenchStats } from './benchStats'
import { modelUrl, premadeUrl } from './siteRoot'

/** Timed runs per benchmark. */
export const BENCH_RUNS = 20
/** The Pre_Made_Label whose Whole_Tile (row 0, column 0) is read. */
export const BENCH_PRODUCT_ID = 1001

export interface BenchResult {
  /** The providers passed to loadTileReader, in order of preference. */
  readonly requested: readonly ExecutionProvider[]
  readonly bundleId: string
  /** The provider the session runs on. */
  readonly provider: ExecutionProvider
  readonly numThreads: number
  readonly crossOriginIsolated: boolean
  readonly multiThreaded: boolean
  /** Wall time of loadTileReader: fetch, size and sha256 check, session create, one warm-up run. */
  readonly sessionCreateMs: number
  readonly tile: { readonly row: number; readonly col: number; readonly x: number; readonly y: number }
  readonly stats: BenchStats
  /** Decode of the first timed run's logits. */
  readonly decoded: DecodeResult
  readonly expectedId: number
}

const ms = (v: number) => `${v.toFixed(1)} ms`

/** The result as display lines, one value per line. Pure. */
export function benchLines(r: BenchResult): string[] {
  const width = String(r.stats.runs).length
  const decodedText = r.decoded === null ? 'no read' : `ID ${r.decoded.id} (${r.decoded.correctedBits} bits corrected)`
  const ok = r.decoded !== null && r.decoded.id === r.expectedId
  return [
    `requested ${r.requested.join(', ')}`,
    `provider ${r.provider}`,
    `numThreads ${r.numThreads}`,
    `crossOriginIsolated ${r.crossOriginIsolated}`,
    `multiThreaded ${r.multiThreaded}`,
    `bundle ${r.bundleId}`,
    `tile r${r.tile.row}c${r.tile.col} at (${r.tile.x}, ${r.tile.y})`,
    `session create ${ms(r.sessionCreateMs)}`,
    `(fetch, check, create, 1 warm-up run)`,
    ...r.stats.each.map((v, i) => `run ${String(i + 1).padStart(width, ' ')} ${ms(v)}`),
    `median ${ms(r.stats.median)}`,
    `mean ${ms(r.stats.mean)}`,
    `decoded ${decodedText}`,
    `decodes to ${r.expectedId} ${ok ? 'yes' : 'no'}`,
  ]
}

/** Decode a PNG to 8-bit RGBA with no colour-space conversion. */
async function decodePng(url: string): Promise<RgbaFrame> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`GET ${url} failed with ${res.status} ${res.statusText}`)
  const bitmap = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('canvas 2d context is not available')
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()
  return ctx.getImageData(0, 0, canvas.width, canvas.height)
}

/** Load the reader with `providers`, then time BENCH_RUNS runs on Whole_Tile (0, 0) of premade/1001. */
export async function runReaderBench(providers: readonly ExecutionProvider[], status: (line: string) => void): Promise<BenchResult> {
  const [{ loadTileReader }, { BUNDLE_ID }] = await Promise.all([import('../reader/browser'), import('../race/readerSource')])
  status('Loading the reader')
  const t0 = performance.now()
  const source: TileReaderSource = await loadTileReader(modelUrl(BUNDLE_ID), { bundleId: BUNDLE_ID, executionProviders: providers })
  const sessionCreateMs = performance.now() - t0

  const { contract } = source
  if (contract.embedding === null) throw new Error(`contract ${contract.bundleId} has no embedding block (embedding.px_per_mm)`)
  status(`Decoding premade/${BENCH_PRODUCT_ID}/label.png`)
  const label = await decodePng(premadeUrl(BENCH_PRODUCT_ID, 'label.png'))
  const tile = wholeTilePixels(LABEL_LAYOUT, contract.embedding.pxPerMm).find((t) => t.row === 0 && t.col === 0)
  if (!tile) throw new Error('the label layout has no Whole_Tile at row 0, column 0')
  const input = imageToInput(cropTile(label, tile.x, tile.y, contract.tilePx))

  status(`Running ${BENCH_RUNS} ×`)
  const times: number[] = []
  let first: Float32Array | null = null
  for (let i = 0; i < BENCH_RUNS; i++) {
    const start = performance.now()
    const logits = await source.runReader(input)
    times.push(performance.now() - start)
    first ??= logits
  }
  return {
    requested: providers,
    bundleId: source.bundleId,
    provider: source.executionProvider,
    numThreads: source.numThreads,
    crossOriginIsolated: globalThis.crossOriginIsolated === true,
    multiThreaded: source.multiThreaded,
    sessionCreateMs,
    tile,
    stats: benchStats(times),
    decoded: decodeMessage(logitsToBits(first!)),
    expectedId: BENCH_PRODUCT_ID,
  }
}

/** Wire the section's two buttons and output element. Works with the camera denied or missing. */
export function mountReaderBench(els: { auto: HTMLButtonElement; wasm: HTMLButtonElement; out: HTMLElement }): void {
  const buttons = [els.auto, els.wasm]
  const run = async (providers: readonly ExecutionProvider[]) => {
    buttons.forEach((b) => (b.disabled = true))
    const show = (lines: string[]) => (els.out.textContent = lines.join('\n'))
    try {
      show([`crossOriginIsolated ${globalThis.crossOriginIsolated === true}`, 'Starting'])
      const result = await runReaderBench(providers, (line) =>
        show([`requested ${providers.join(', ')}`, `crossOriginIsolated ${globalThis.crossOriginIsolated === true}`, line]),
      )
      show(benchLines(result))
    } catch (e) {
      show([`requested ${providers.join(', ')}`, `error ${(e as Error).message}`])
    } finally {
      buttons.forEach((b) => (b.disabled = false))
    }
  }
  els.auto.addEventListener('click', () => run(['webgpu', 'wasm']))
  els.wasm.addEventListener('click', () => run(['wasm']))
}
