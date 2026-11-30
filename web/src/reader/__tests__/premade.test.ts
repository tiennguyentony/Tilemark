// create-label Requirements 25.2 to 25.6 (Pre_Made_Label_Test, R10): each committed Pre_Made_Label in
// web/public/premade/<id>/ is read Whole_Tile by Whole_Tile with readWholeTiles and the committed
// reader.onnx on the Node build of onnxruntime-web (wasm). Every input is committed, so this runs in
// `npm test` and in CI. The byte comparison with training/export/demo-fixtures is premade.fixtures.test.ts.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { encodeMessage } from '../../codec/message'
import { readWholeTiles, wholeTilePixels } from '../labelImage'
import { LABEL_LAYOUT } from '../layout'
import { countDiff, loadContract, loadContractJson, readPng, WEB_DIR } from './fixtures'
import { nodeRunReader } from './ortNode'

vi.setConfig({ testTimeout: 60_000 })

const PRODUCT_IDS = [1001, 1002, 1003] as const
const PREMADE_DIR = join(WEB_DIR, 'public', 'premade')
const contract = loadContract()
const contractJson = loadContractJson()
const readerFrom = (contractJson.reader_from as { bundle_id?: unknown } | undefined)?.bundle_id
/** The bundle IDs a Pre_Made_Label may name: the app's bundle or the bundle its reader.onnx comes from. */
const ACCEPTED_BUNDLE_IDS = [contract.bundleId, ...(typeof readerFrom === 'string' ? [readerFrom] : [])]

interface LabelJson {
  readonly product_id: number
  readonly bundle_id: string
  readonly whole_tiles: ReadonlyArray<readonly [number, number, number, number]>
}

const labelJson = (id: number): LabelJson => JSON.parse(readFileSync(join(PREMADE_DIR, String(id), 'label.json'), 'utf8'))

describe('Pre_Made_Labels decode to their Product_ID (25.2 to 25.6)', () => {
  it('the contract has the embedding block (PX_PER_MM)', () => {
    expect(contract.embedding, `contract ${contract.bundleId}`).not.toBeNull()
  })

  it.each(PRODUCT_IDS)('premade/%i: label.json names the folder product, an accepted bundle_id and the Label_Layout Whole_Tiles', (id) => {
    const j = labelJson(id)
    expect(j.product_id, `premade/${id}/label.json product_id`).toBe(id)
    expect(ACCEPTED_BUNDLE_IDS, `premade/${id}/label.json bundle_id ${j.bundle_id}`).toContain(j.bundle_id)
    const positions = j.whole_tiles.map(([row, col, x, y]) => ({ row, col, x, y }))
    expect(positions, `premade/${id}/label.json whole_tiles`).toEqual(LABEL_LAYOUT.wholeTiles.map((t) => ({ ...t })))
  })

  it.each(PRODUCT_IDS)('premade/%i: each Whole_Tile decodes to the folder Product_ID', async (id) => {
    const j = labelJson(id)
    const label = readPng(join(PREMADE_DIR, String(id), 'label.png'))
    const runReader = await nodeRunReader()
    // Take the tiles from label.json's whole_tiles (checked against LABEL_LAYOUT above).
    const layout = { ...LABEL_LAYOUT, wholeTiles: j.whole_tiles.map(([row, col, x, y]) => ({ row, col, x, y })) }
    expect(wholeTilePixels(layout, contract.embedding!.pxPerMm).length).toBeGreaterThan(0)
    const read = await readWholeTiles(label, { contract, runReader, layout })
    const expected = encodeMessage(id)
    for (const t of read.tiles) {
      const wrong = countDiff(t.bits, expected)
      const decoded = t.result === null ? 'no read' : `ID ${t.result.id} (${t.result.correctedBits} corrected)`
      console.log(`premade/${id} tile r${t.row}c${t.col} at (${t.x}, ${t.y}): ${decoded}, ${wrong} bits wrong against encodeMessage(${id}), ${t.ms.toFixed(1)} ms, bundle_id ${j.bundle_id}`)
    }
    for (const t of read.tiles) {
      const decoded = t.result === null ? 'no read' : `ID ${t.result.id}`
      expect(
        t.result?.id,
        `label premade/${id}, tile r${t.row}c${t.col} at (${t.x}, ${t.y}): decoded ${decoded}, ${countDiff(t.bits, expected)} bits wrong, bundle_id ${j.bundle_id}`,
      ).toBe(id)
    }
  })
})
