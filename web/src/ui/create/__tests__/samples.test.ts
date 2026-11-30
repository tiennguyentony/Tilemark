// Requirements 5.4, 5.5 and 5.8 (create-label task 20.1, Decision 7): the committed
// Sample_Previews in web/public/samples/ against the `samples` entries of bundle-manifest.json,
// and the static Sample list in samples.ts. Runs on a clean checkout; the comparison with the
// bundle files is in samples.fixtures.test.ts.
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { WEB_DIR } from '../../../reader/__tests__/fixtures'
import { DEFAULT_SAMPLE_ID, SAMPLE_IDS, samplePreviewFile, samplePreviewUrl } from '../samples'

interface Entry {
  readonly path: string
  readonly from: string
  readonly bytes: number
  readonly sha256: string
}

const manifest: { readonly samples: { readonly files: readonly Entry[] } } = JSON.parse(
  readFileSync(join(WEB_DIR, 'src', 'reader', '__tests__', 'bundle-manifest.json'), 'utf8'),
)
const SAMPLES_DIR = join(WEB_DIR, 'public', 'samples')
const sha256 = (buf: Buffer) => createHash('sha256').update(buf).digest('hex')

describe('Sample_Previews against bundle-manifest.json (5.8)', () => {
  it.each(manifest.samples.files.map((f) => [f.path, f] as const))(
    'samples/%s has the recorded bytes and SHA-256',
    (_path, entry) => {
      const path = join(SAMPLES_DIR, entry.path)
      if (!existsSync(path)) throw new Error(`${entry.path} not found at ${path}`)
      const buf = readFileSync(path)
      expect(buf.length, entry.path).toBe(entry.bytes)
      expect(sha256(buf), entry.path).toBe(entry.sha256)
    },
  )

  it('web/public/samples holds exactly the manifest files', () => {
    if (!existsSync(SAMPLES_DIR)) throw new Error(`Sample_Previews not found at ${SAMPLES_DIR}`)
    expect(readdirSync(SAMPLES_DIR).sort()).toEqual(manifest.samples.files.map((f) => f.path).sort())
  })

  it('sample-1 comes from embedder_fixtures/whole_label/artwork.png, the others from samples/', () => {
    const from = Object.fromEntries(manifest.samples.files.map((f) => [f.path, f.from]))
    expect(from).toEqual({
      'sample-1.png': 'embedder_fixtures/whole_label/artwork.png',
      'sample_01.png': 'samples/sample_01.png',
      'sample_02.png': 'samples/sample_02.png',
      'sample_03.png': 'samples/sample_03.png',
      'sample_04.png': 'samples/sample_04.png',
      'sample_05.png': 'samples/sample_05.png',
    })
  })
})

describe('samples.ts (5.4, 5.5)', () => {
  it('holds exactly the 6 Sample_IDs, sample-1 first and default', () => {
    expect([...SAMPLE_IDS]).toEqual(['sample-1', 'sample_01', 'sample_02', 'sample_03', 'sample_04', 'sample_05'])
    expect(DEFAULT_SAMPLE_ID).toBe('sample-1')
    expect(Object.isFrozen(SAMPLE_IDS)).toBe(true)
  })

  it('every Sample_ID has a preview in the manifest and matches the Sample_ID rule', () => {
    const files = manifest.samples.files.map((f) => f.path).sort()
    expect(SAMPLE_IDS.map(samplePreviewFile).sort()).toEqual(files)
    for (const id of SAMPLE_IDS) expect(id).toMatch(/^[a-z0-9_-]{1,64}$/)
  })

  it('the preview URL is relative to the site root on both hosts', () => {
    expect(samplePreviewUrl('sample-1', new URL('https://example.vercel.app/'))).toBe(
      'https://example.vercel.app/samples/sample-1.png',
    )
    expect(samplePreviewUrl('sample_03', new URL('https://tiennguyentony.github.io/ShadowCode/'))).toBe(
      'https://tiennguyentony.github.io/ShadowCode/samples/sample_03.png',
    )
  })
})
