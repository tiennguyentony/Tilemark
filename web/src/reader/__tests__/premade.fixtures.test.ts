// Requirement 1.3 and 25.1 (create-label): the Pre_Made_Labels in web/public/premade/<id>/ are
// byte-identical to training/export/demo-fixtures/synthetic/<id>/, and the fixtures/ entries of
// bundle-manifest.json match the files copied by `npm run copy-bundle`.
// Needs the git-ignored demo fixtures (TILEMARK_DEMO_FIXTURES) and the copy's fixtures/.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import { bundleDir, FIXTURE_ROOT, requireDir, WEB_DIR } from './fixtures'

interface Entry {
  readonly path: string
  readonly bytes: number
  readonly sha256: string
}

const manifest: { readonly files: readonly Entry[] } = JSON.parse(
  readFileSync(join(WEB_DIR, 'src', 'reader', '__tests__', 'bundle-manifest.json'), 'utf8'),
)

const PREMADE_DIR = join(WEB_DIR, 'public', 'premade')
const FIXTURE_HINT =
  'Set TILEMARK_DEMO_FIXTURES to the demo-fixtures folder (it exists only in the main checkout, D:\\Coding\\ShadowCode\\training\\export\\demo-fixtures).'

const sha256 = (buf: Buffer) => createHash('sha256').update(buf).digest('hex')

function* files(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) yield* files(p)
    else yield p
  }
}

const rel = (root: string, f: string) => relative(root, f).split(sep).join('/')

describe('Pre_Made_Labels against the demo fixtures (25.1)', () => {
  it('each web/public/premade/<id>/ file is byte-identical to synthetic/<id>/', () => {
    requireDir(PREMADE_DIR, 'Pre_Made_Labels', 'Copy them as task 3.1 of the create-label spec states.')
    const synthetic = requireDir(join(FIXTURE_ROOT, 'synthetic'), 'synthetic Fixture_Set', FIXTURE_HINT)
    const ids = readdirSync(PREMADE_DIR, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()
    expect(ids).toEqual(['1001', '1002', '1003'])
    for (const id of ids) {
      const src = requireDir(join(synthetic, id), `synthetic fixture folder ${id}`, FIXTURE_HINT)
      const copies = [...files(join(PREMADE_DIR, id))]
      expect(copies.length, id).toBeGreaterThan(0)
      for (const copy of copies) {
        const name = rel(join(PREMADE_DIR, id), copy)
        expect(readFileSync(copy).equals(readFileSync(join(src, name))), `${id}/${name}`).toBe(true)
      }
    }
  })
})

describe('bundle-manifest fixtures/ entries against the copied fixtures (1.3)', () => {
  it('the fixtures/ entries match the files copied by npm run copy-bundle', () => {
    const dir = requireDir(join(bundleDir(), 'fixtures'), "the copy's fixtures/ folder", 'Run `npm run copy-bundle` in /web.')
    const entries = manifest.files.filter((f) => f.path.startsWith('fixtures/'))
    const copied = [...files(dir)].map((f) => `fixtures/${rel(dir, f)}`).sort()
    expect(copied).toEqual(entries.map((f) => f.path).sort())
    for (const entry of entries) {
      const buf = readFileSync(join(bundleDir(), entry.path))
      expect(buf.length, entry.path).toBe(entry.bytes)
      expect(sha256(buf), entry.path).toBe(entry.sha256)
    }
  })
})
