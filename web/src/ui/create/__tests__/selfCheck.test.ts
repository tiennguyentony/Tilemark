// create-label task 19.1 (Requirements 16.1 to 16.4, 16.6): selfCheck on the committed
// Pre_Made_Label 1001 (web/public/premade/1001/label.png, decoded with pngjs), once with a
// scripted runReader and once with the committed reader.onnx on onnxruntime-web wasm in Node.
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { encodeMessage } from '../../../codec/message'
import type { RunReader } from '../../../reader/types'
import { loadContract, readPng, WEB_DIR } from '../../../reader/__tests__/fixtures'
import { nodeRunReader } from '../../../reader/__tests__/ortNode'
import { selfCheck } from '../selfCheck'

vi.setConfig({ testTimeout: 60_000 })

const contract = loadContract()
const label = readPng(join(WEB_DIR, 'public', 'premade', '1001', 'label.png'))

/** A runReader that returns, for call k, logits of ±1 whose bits are encodeMessage(ids[k]). */
function scriptedRunReader(ids: number[]): { runReader: RunReader; inputs: Float32Array[] } {
  const inputs: Float32Array[] = []
  const runReader: RunReader = async (input) => {
    const id = ids[inputs.length]
    inputs.push(input)
    return Float32Array.from(encodeMessage(id), (b) => (b ? 1 : -1))
  }
  return { runReader, inputs }
}

/** A clock that advances by the given steps, one value per call. */
function steppedClock(values: number[]): () => number {
  let i = 0
  return () => values[i++]
}

describe('selfCheck with a scripted runReader', () => {
  it('reads both Whole_Tiles at TILE_PX, counts tiles with the Product_ID and reports each ms', async () => {
    const { runReader, inputs } = scriptedRunReader([1001, 4242])
    const now = steppedClock([0, 12.5, 20, 27])
    const strict = await selfCheck(label, { contract, runReader, now }, 1001, 2)
    expect(inputs.map((x) => x.length)).toEqual([3 * contract.tilePx * contract.tilePx, 3 * contract.tilePx * contract.tilePx])
    expect(strict.total).toBe(2)
    expect(strict.passed).toBe(1)
    expect(strict.pass).toBe(false)
    expect(strict.tiles.map((t) => [t.x, t.y])).toEqual([[169, 169], [169, 553]])
    expect(strict.tiles.map((t) => t.ms)).toEqual([12.5, 7])

    const lenient = await selfCheck(label, { contract, runReader: scriptedRunReader([1001, 4242]).runReader }, 1001, 1)
    expect(lenient.pass).toBe(true)
  })

  it('rejects a threshold outside [1, number of Whole_Tiles] before any Reader run', async () => {
    const { runReader, inputs } = scriptedRunReader([1001, 1001])
    await expect(selfCheck(label, { contract, runReader }, 1001, 0)).rejects.toThrow(RangeError)
    await expect(selfCheck(label, { contract, runReader }, 1001, 3)).rejects.toThrow(RangeError)
    expect(inputs).toHaveLength(0)
  })
})

describe('selfCheck with the committed reader.onnx', () => {
  it('premade/1001 passes 2 of 2 for ID 1001', async () => {
    const r = await selfCheck(label, { contract, runReader: await nodeRunReader() }, 1001, 2)
    expect(r).toMatchObject({ passed: 2, total: 2, pass: true })
    for (const t of r.tiles) expect(t.ms).toBeGreaterThanOrEqual(0)
  })

  it('premade/1001 fails for ID 1002', async () => {
    const r = await selfCheck(label, { contract, runReader: await nodeRunReader() }, 1002, 2)
    expect(r).toMatchObject({ passed: 0, total: 2, pass: false })
  })
})
