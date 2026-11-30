// create-label task 19.3: runCreate outcomes and the health gate's pending text, with a fake
// server and a scripted runReader on the committed Pre_Made_Label 1001's pixels.
// The property test is 19.4, the timeout test 19.5.
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { decodeMessage, encodeMessage } from '../../../codec/message'
import type { RunReader } from '../../../reader/types'
import { loadContract, readPng, WEB_DIR } from '../../../reader/__tests__/fixtures'
import { runCreate, type CreateDeps } from '../createFlow'
import { createHealthGate } from '../healthGate'
import { Unreachable, type LabelResponse } from '../labelClient'

const contract = loadContract()
const label = readPng(join(WEB_DIR, 'public', 'premade', '1001', 'label.png'))
const png = new Blob([new Uint8Array([1])], { type: 'image/png' })

/**
 * Fake deps. `tilesPass[k]` says, per Whole_Tile of attempt k, whether it decodes to that
 * attempt's Product_ID; `responses[k]` overrides the server answer of attempt k.
 */
function fakeDeps(
  tilesPass: boolean[][],
  responses: Array<LabelResponse | Error | undefined> = [],
  ids: number[] = [0, 1001, 7, 1002, 8, 9],
) {
  const sentIds: number[] = []
  const attempts: Array<[number, number]> = []
  let next = 0
  let read = 0
  const runReader: RunReader = async () => {
    const attempt = sentIds.length - 1
    const tile = read++ % 2
    const id = tilesPass[attempt][tile] ? sentIds[attempt] : 4242
    return Float32Array.from(encodeMessage(id), (b) => (b ? 1 : -1))
  }
  const deps: CreateDeps = {
    nextU32: () => ids[next++],
    async requestLabel(bits, sampleId) {
      expect(sampleId).toBe('sample-1')
      const decoded = decodeMessage(bits)
      sentIds.push(decoded === null ? -1 : decoded.id)
      const r = responses[sentIds.length - 1]
      if (r instanceof Error) throw r
      return r ?? { ok: true, png, bundleId: '20261129-0c5d0ac' }
    },
    decodePng: async () => label,
    reader: { contract, runReader },
    onAttempt: (k, of) => attempts.push([k, of]),
  }
  return { deps, sentIds, attempts }
}

const cfg = { serverUrl: 'https://label.example' }

describe('runCreate', () => {
  it('shows the first attempt that passes 2 of 2, with a fresh allowed Product_ID per attempt', async () => {
    const f = fakeDeps([[true, false], [true, true]])
    const out = await runCreate('sample-1', f.deps, cfg)
    expect(f.sentIds).toEqual([7, 8])
    expect(f.attempts).toEqual([[1, 3], [2, 3]])
    expect(out).toMatchObject({ kind: 'shown', productId: 8, passed: 2, attempts: 2, bundleId: '20261129-0c5d0ac' })
  })

  it('gives too-plain after 3 failed attempts', async () => {
    const f = fakeDeps([[false, false], [true, false], [false, true]])
    expect(await runCreate('sample-1', f.deps, cfg)).toEqual({ kind: 'too-plain', attempts: 3 })
    expect(f.sentIds).toHaveLength(3)
  })

  it('stops on a 4xx with the server message', async () => {
    const f = fakeDeps([[false, false]], [undefined, { ok: false, status: 422, message: 'unknown sample_id' }])
    expect(await runCreate('sample-1', f.deps, cfg)).toEqual({ kind: 'client-error', status: 422, message: 'unknown sample_id' })
    expect(f.sentIds).toHaveLength(2)
  })

  it('maps Unreachable reasons and a missing Server_URL to unreachable', async () => {
    for (const reason of ['timeout', 'network', 'server-error'] as const) {
      const f = fakeDeps([], [new Unreachable(reason)])
      expect(await runCreate('sample-1', f.deps, cfg)).toEqual({ kind: 'unreachable', reason })
    }
    const f = fakeDeps([])
    expect(await runCreate('sample-1', f.deps, { serverUrl: null })).toEqual({ kind: 'unreachable', reason: 'no-server-url' })
    expect(f.attempts).toEqual([])
  })
})

describe('health gate', () => {
  it('shows waking up only before the first health 200, then "Making your label (attempt k of 3)"', () => {
    const gate = createHealthGate()
    expect(gate.status({ kind: 'health' }, false).kind).toBe('checking')
    expect(gate.status({ kind: 'health' }, true).kind).toBe('waking-up')
    expect(gate.status({ kind: 'label', attempt: 1, of: 3 }, true).kind).toBe('waking-up')
    expect(gate.status({ kind: 'label', attempt: 1, of: 3 }, false)).toMatchObject({ kind: 'making', text: 'Making your label (attempt 1 of 3)' })
    gate.confirm()
    expect(gate.confirmed).toBe(true)
    expect(gate.status({ kind: 'label', attempt: 2, of: 3 }, true)).toMatchObject({ kind: 'making', text: 'Making your label (attempt 2 of 3)' })
  })
})
