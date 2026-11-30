// Feature: create-label, Property 16: self-check and retry decide show, retry and give-up
// **Validates: Requirements 16.2, 16.6, 16.7**
//
// Scripted per-tile outcomes with a fake reader and a fake server, threshold 2. The real ONNX
// reader never runs: runReader returns logits built from the scripted ID. The Pre_Made_Label
// 1001's pixels are read once per file and stand in for every returned PNG.
import { join } from 'node:path'
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { decodeMessage, encodeMessage } from '../../../codec/message'
import { LABEL_LAYOUT } from '../../../reader/layout'
import type { RunReader } from '../../../reader/types'
import { loadContract, readPng, WEB_DIR } from '../../../reader/__tests__/fixtures'
import { MAX_CREATE_ATTEMPTS, PRE_MADE_IDS } from '../config'
import { runCreate, type CreateDeps } from '../createFlow'
import { isAllowedProductId, RESERVED_ID } from '../productId'

const FC_SEED = 0x16
const NUM_RUNS = 100
const THRESHOLD = 2
const OTHER_ID = 4242

const contract = loadContract()
const label = readPng(join(WEB_DIR, 'public', 'premade', '1001', 'label.png'))
const png = new Blob([new Uint8Array([1])], { type: 'image/png' })

/** Bits that decode to null: an encoding of OTHER_ID with its first 12 bits flipped, checked below. */
const NO_READ_BITS = (() => {
  const bits = encodeMessage(OTHER_ID)
  for (let i = 0; i < 12; i++) bits[i] ^= 1
  return bits
})()

const toLogits = (bits: Uint8Array) => Float32Array.from(bits, (b) => (b ? 1 : -1))

/**
 * Per Whole_Tile of an attempt: `match` decodes to that attempt's Product_ID, `previous` to the
 * ID of an earlier attempt (or OTHER_ID on attempt 1), `other` to OTHER_ID, `none` to no read.
 */
type TileOutcome = 'match' | 'previous' | 'other' | 'none'
const tileOutcome: fc.Arbitrary<TileOutcome> = fc.oneof(
  { arbitrary: fc.constant<TileOutcome>('match'), weight: 4 },
  { arbitrary: fc.constantFrom<TileOutcome>('previous', 'other', 'none'), weight: 3 },
)
const attemptScript = fc.array(tileOutcome, { minLength: 2, maxLength: 2 })
const script = fc.array(attemptScript, { minLength: MAX_CREATE_ATTEMPTS, maxLength: MAX_CREATE_ATTEMPTS })

const FORBIDDEN = [RESERVED_ID, ...PRE_MADE_IDS]
const allowedId = fc.nat({ max: 0xffffffff }).filter((v) => !FORBIDDEN.includes(v) && v !== OTHER_ID)
/** Per attempt: forbidden values pickProductId must skip, then the attempt's allowed ID. */
const idDraws = fc.tuple(
  fc.uniqueArray(allowedId, { minLength: MAX_CREATE_ATTEMPTS, maxLength: MAX_CREATE_ATTEMPTS }),
  fc.array(fc.array(fc.constantFrom(...FORBIDDEN), { maxLength: 3 }), {
    minLength: MAX_CREATE_ATTEMPTS,
    maxLength: MAX_CREATE_ATTEMPTS,
  }),
)

function fakeDeps(outcomes: TileOutcome[][], draws: number[]) {
  const sentIds: number[] = []
  const attempts: Array<[number, number]> = []
  let next = 0
  let tile = 0
  const runReader: RunReader = async () => {
    const k = sentIds.length - 1
    const outcome = outcomes[k][tile++]
    if (outcome === 'none') return toLogits(NO_READ_BITS)
    const id = outcome === 'match' ? sentIds[k] : outcome === 'previous' && k > 0 ? sentIds[k - 1] : OTHER_ID
    return toLogits(encodeMessage(id))
  }
  const deps: CreateDeps = {
    nextU32: () => {
      if (next >= draws.length) throw new Error('runCreate drew more IDs than scripted')
      return draws[next++]
    },
    async requestLabel(bits) {
      const decoded = decodeMessage(bits)
      sentIds.push(decoded === null ? -1 : decoded.id)
      tile = 0
      return { ok: true, png, bundleId: contract.bundleId }
    },
    decodePng: async () => label,
    reader: { contract, runReader },
    onAttempt: (k, of) => attempts.push([k, of]),
  }
  return { deps, sentIds, attempts }
}

describe('Feature: create-label, Property 16: self-check and retry decide show, retry and give-up', () => {
  it('uses a 2-tile layout, 3 attempts and a no-read pattern that decodes to null', () => {
    expect(LABEL_LAYOUT.wholeTiles).toHaveLength(2)
    expect(MAX_CREATE_ATTEMPTS).toBe(3)
    expect(decodeMessage(NO_READ_BITS)).toBeNull()
  })

  it('shows the first attempt with 2 of 2 tiles on its own ID, else too-plain after exactly 3 attempts', async () => {
    await fc.assert(
      fc.asyncProperty(script, idDraws, async (outcomes, [ids, skips]) => {
        const draws = ids.flatMap((id, k) => [...skips[k], id])
        const f = fakeDeps(outcomes, draws)
        const out = await runCreate('sample-1', f.deps, { serverUrl: 'https://label.example', threshold: THRESHOLD })

        const first = outcomes.findIndex((tiles) => tiles.every((t) => t === 'match'))
        const ran = first === -1 ? MAX_CREATE_ATTEMPTS : first + 1

        // A fresh allowed Product_ID per attempt, in draw order, and one onAttempt(k, 3) each.
        expect(f.sentIds).toEqual(ids.slice(0, ran))
        expect(f.sentIds.every(isAllowedProductId)).toBe(true)
        expect(new Set(f.sentIds).size).toBe(ran)
        expect(f.attempts).toEqual(Array.from({ length: ran }, (_, i) => [i + 1, MAX_CREATE_ATTEMPTS]))

        if (first === -1) {
          expect(out).toEqual({ kind: 'too-plain', attempts: MAX_CREATE_ATTEMPTS })
        } else {
          if (out.kind !== 'shown') throw new Error(`expected shown at attempt ${ran}, got ${JSON.stringify(out)}`)
          expect({ productId: out.productId, passed: out.passed, attempts: out.attempts }).toEqual({
            productId: ids[first],
            passed: 2,
            attempts: ran,
          })
          // The shown result carries the attempt's own PNG and decoded pixels (compared by identity).
          expect(out.png === png && out.label === label).toBe(true)
        }
      }),
      { numRuns: NUM_RUNS, seed: FC_SEED },
    )
    // About 1 s alone; over the 5 s default when it shares the CPU with the full `npm test` run.
  }, 60_000)
})
