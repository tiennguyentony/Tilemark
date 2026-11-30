// Requirement 5.8 (create-label task 20.1, Decision 7): each Sample_Preview in
// web/public/samples/ is byte-identical to the Model_Bundle file it was copied from.
// Needs the git-ignored source bundle (TILEMARK_BUNDLE_SRC). A missing folder fails with its path.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BUNDLE_ID, requireDir, WEB_DIR } from '../../../reader/__tests__/fixtures'

interface Entry {
  readonly path: string
  readonly from: string
}

const manifest: { readonly samples: { readonly files: readonly Entry[] } } = JSON.parse(
  readFileSync(join(WEB_DIR, 'src', 'reader', '__tests__', 'bundle-manifest.json'), 'utf8'),
)
const SAMPLES_DIR = join(WEB_DIR, 'public', 'samples')
const BUNDLE_HINT = `Set TILEMARK_BUNDLE_SRC to the bundle folder (it exists only in the main checkout, D:\\Coding\\ShadowCode\\training\\export\\${BUNDLE_ID}).`

describe('Sample_Previews against the bundle files (5.8)', () => {
  it('each web/public/samples/ file is byte-identical to its bundle file', () => {
    requireDir(SAMPLES_DIR, 'Sample_Previews', 'Copy them as task 20.1 of the create-label spec states.')
    const src = requireDir(
      process.env.TILEMARK_BUNDLE_SRC ?? join(WEB_DIR, '..', 'training', 'export', BUNDLE_ID),
      'source bundle',
      BUNDLE_HINT,
    )
    expect(manifest.samples.files).toHaveLength(6)
    for (const entry of manifest.samples.files) {
      const from = join(src, entry.from)
      const copy = readFileSync(join(SAMPLES_DIR, entry.path))
      expect(copy.equals(readFileSync(from)), `${entry.path} vs ${from}`).toBe(true)
    }
  })
})
