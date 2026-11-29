// Requirement 1.3, 1.10 and 25.1 (create-label): the committed copies in web/public/ against
// bundle-manifest.json. Runs on a clean checkout: only the committed entries are checked here
// (reader.onnx, contract.json, the premade files). The git-ignored fixtures/ entries and the
// comparison with the sources are in bundle.fixtures.test.ts and premade.fixtures.test.ts.
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BUNDLE_ID, WEB_DIR } from './fixtures'

interface Entry {
  readonly path: string
  readonly bytes: number
  readonly sha256: string
}

interface Manifest {
  readonly bundle_id: string
  readonly files: readonly Entry[]
  readonly premade: { readonly files: readonly Entry[] }
}

const manifest: Manifest = JSON.parse(readFileSync(join(WEB_DIR, 'src', 'reader', '__tests__', 'bundle-manifest.json'), 'utf8'))
const CONTRACT_SHA256 = '4f4bf9a61127fcaa4865c851366e0099df94793db4c5e9063e968c99e12635a5'
const PUBLIC_DIR = join(WEB_DIR, 'public')
const PREMADE_DIR = join(PUBLIC_DIR, 'premade')
const MODEL_DIR = join(PUBLIC_DIR, 'models', manifest.bundle_id)

const sha256 = (buf: Buffer) => createHash('sha256').update(buf).digest('hex')

function* files(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) yield* files(p)
    else yield p
  }
}

function readCopy(dir: string, entry: Entry): Buffer {
  const path = join(dir, entry.path)
  if (!existsSync(path)) throw new Error(`${entry.path} not found at ${path}`)
  return readFileSync(path)
}

/** The committed model entries: everything except the git-ignored fixtures/. */
const committedModelFiles: Entry[] = manifest.files.filter((f) => !f.path.startsWith('fixtures/'))

describe('Web_Model_Copy and Pre_Made_Labels against bundle-manifest.json (1.3, 1.10, 25.1)', () => {
  it('the manifest names the app bundle and holds reader.onnx and contract.json', () => {
    expect(manifest.bundle_id).toBe(BUNDLE_ID)
    expect(committedModelFiles.map((f) => f.path).sort()).toEqual(['contract.json', 'reader.onnx'])
  })

  it.each(committedModelFiles.map((f) => [f.path, f] as const))(
    '1.3, 1.10: models/%s has the recorded bytes and SHA-256',
    (_path, entry) => {
      const buf = readCopy(MODEL_DIR, entry)
      expect(buf.length, entry.path).toBe(entry.bytes)
      expect(sha256(buf), entry.path).toBe(entry.sha256)
    },
  )

  it('1.10: contract.json has the pinned SHA-256', () => {
    const entry = committedModelFiles.find((f) => f.path === 'contract.json')
    expect(entry?.sha256).toBe(CONTRACT_SHA256)
    expect(sha256(readFileSync(join(MODEL_DIR, 'contract.json')))).toBe(CONTRACT_SHA256)
  })

  it.each(manifest.premade.files.map((f) => [f.path, f] as const))(
    '25.1: premade/%s has the recorded bytes and SHA-256',
    (_path, entry) => {
      const buf = readCopy(PREMADE_DIR, entry)
      expect(buf.length, entry.path).toBe(entry.bytes)
      expect(sha256(buf), entry.path).toBe(entry.sha256)
    },
  )

  it('25.1: web/public/premade holds exactly the manifest premade files', () => {
    if (!existsSync(PREMADE_DIR)) throw new Error(`Pre_Made_Labels not found at ${PREMADE_DIR}`)
    const onDisk = [...files(PREMADE_DIR)].map((f) => relative(PREMADE_DIR, f).split(sep).join('/')).sort()
    expect(onDisk).toEqual(manifest.premade.files.map((f) => f.path).sort())
  })

  it('1.3: no file named embedder.onnx exists under web/public/', () => {
    const found = [...files(PUBLIC_DIR)].filter((f) => f.split(sep).pop() === 'embedder.onnx')
    expect(found).toEqual([])
  })
})
