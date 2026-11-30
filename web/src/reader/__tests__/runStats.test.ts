// create-label Requirements 13.12, 13.13, 13.14, 24.4: Run_Stats (Multi_Threaded, Num_Threads, ms per run).
// loadTileReader imports onnxruntime-web directly and takes no ORT module, so its thread choice is
// tested through the pure helper it calls, chooseNumThreads.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { encodeMessage } from '../../codec/message'
import { parseContract } from '../contract'
import { readWholeTiles } from '../labelImage'
import { chooseNumThreads, defaultNumThreads, isMultiThreaded } from '../runStats'
import { WEB_DIR } from './fixtures'

describe('isMultiThreaded (13.13)', () => {
  it('is true only for wasm, more than 1 thread and an isolated page', () => {
    expect(isMultiThreaded('wasm', 4, true)).toBe(true)
    expect(isMultiThreaded('wasm', 2, true)).toBe(true)
  })

  it('is false for webgpu', () => {
    expect(isMultiThreaded('webgpu', 4, true)).toBe(false)
  })

  it('is false for 1 thread', () => {
    expect(isMultiThreaded('wasm', 1, true)).toBe(false)
  })

  it('is false when the page is not isolated, also with 4 threads', () => {
    expect(isMultiThreaded('wasm', 1, false)).toBe(false)
    expect(isMultiThreaded('wasm', 4, false)).toBe(false)
  })
})

describe('defaultNumThreads (13.14, 24.4)', () => {
  it('is 1 without isolation and min(4, cores) with it', () => {
    expect(defaultNumThreads(false, 8)).toBe(1)
    expect(defaultNumThreads(true, 8)).toBe(4)
    expect(defaultNumThreads(true, 2)).toBe(2)
  })
})

describe('chooseNumThreads, the loader rule (13.14, 24.4)', () => {
  it('gives 1 without isolation even when numThreads is passed', () => {
    expect(chooseNumThreads(4, false, 8)).toBe(1)
    expect(chooseNumThreads(undefined, false, 8)).toBe(1)
  })

  it('uses the passed numThreads with isolation, else the default', () => {
    expect(chooseNumThreads(3, true, 8)).toBe(3)
    expect(chooseNumThreads(undefined, true, 8)).toBe(4)
    expect(chooseNumThreads(undefined, true, 2)).toBe(2)
  })

  it('throws RangeError for a numThreads that is not a positive integer', () => {
    for (const bad of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => chooseNumThreads(bad, true, 8), String(bad)).toThrow(RangeError)
      expect(() => chooseNumThreads(bad, false, 8), String(bad)).toThrow(RangeError)
    }
  })
})

describe('readWholeTiles ms per run (13.12)', () => {
  it('gives each tile the clock difference around its own Reader run', async () => {
    const contract = parseContract(
      JSON.parse(readFileSync(join(WEB_DIR, 'public', 'models', '20261129-0c5d0ac', 'contract.json'), 'utf8')),
    )
    const width = 876
    const height = 1144
    const label = { width, height, data: new Uint8ClampedArray(width * height * 4).fill(255) }
    // Fake clock: each call returns the next value. Tile 0 runs from 10 to 17, tile 1 from 100 to 112.5.
    const ticks = [10, 17, 100, 112.5]
    const now = () => {
      const t = ticks.shift()
      if (t === undefined) throw new Error('clock read more often than expected')
      return t
    }
    const logits = Float32Array.from(encodeMessage(1001), (b) => (b ? 2 : -2))
    let runs = 0
    const runReader = async () => {
      runs++
      return logits
    }
    const read = await readWholeTiles(label, { contract, runReader, now })
    expect(runs).toBe(2)
    expect(read.tiles.map((t) => t.ms)).toEqual([7, 12.5])
    expect(ticks).toEqual([])
  })
})
