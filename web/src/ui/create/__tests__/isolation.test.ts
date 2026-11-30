// create-label task 23.1. Requirements 13.10, 18.6, 21.2, 21.3 and Decision 22:
// - the scanning modules (Reader_Core, Message_Codec, Fragment_Codec, sessionProducts, the
//   Scan_Page scripts) and the race modules never import labelClient, directly or transitively;
// - labelClient is imported only from web/src/ui/create/**;
// - fragment.ts imports nothing; sessionProducts.ts imports only ./config and ./fragment;
// - web/src/ui/race.ts does not import sessionProducts;
// - no file under web/src holds a Label_Server URL (see the URL rules below).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = fileURLToPath(new URL('../../../', import.meta.url))
const LABEL_CLIENT = path.join(SRC, 'ui', 'create', 'labelClient.ts')
const CREATE_DIR = path.join(SRC, 'ui', 'create')

const IMPORT_RE = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g
const CODE_EXT = /\.(ts|mts|js|mjs)$/

const read = (file: string) => readFileSync(file, 'utf8')
const specifiers = (src: string) => [...src.matchAll(IMPORT_RE)].map((m) => m[1] ?? m[2] ?? m[3])
const stripComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
const rel = (file: string) => path.relative(SRC, file).split(path.sep).join('/')

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })
}

/** The file a relative specifier names, or null for a package import. */
function resolve(from: string, spec: string): string | null {
  if (!spec.startsWith('.')) return null
  const base = path.resolve(path.dirname(from), spec.replace(/\?.*$/, ''))
  for (const candidate of [base, `${base}.ts`, path.join(base, 'index.ts')]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate
  }
  throw new Error(`${rel(from)}: cannot resolve ${spec}`)
}

/** Every source file reachable from `entry` through relative imports, `entry` included. */
function closure(entry: string): Set<string> {
  const seen = new Set<string>()
  const queue = [entry]
  while (queue.length > 0) {
    const file = queue.shift()!
    if (seen.has(file)) continue
    seen.add(file)
    if (!CODE_EXT.test(file)) continue
    for (const spec of specifiers(read(file))) {
      const target = resolve(file, spec)
      if (target) queue.push(target)
    }
  }
  return seen
}

const ALL_FILES = walk(SRC)
const isTest = (file: string) => rel(file).includes('__tests__/') || /\.test\.ts$/.test(file)
const SOURCES = ALL_FILES.filter((f) => CODE_EXT.test(f) && !isTest(f))

/** The scanning and race modules of Requirement 21.2 (their own source files, tests excluded). */
const SCANNING_ENTRIES = SOURCES.filter((f) => {
  const r = rel(f)
  return (
    r.startsWith('reader/') ||
    r.startsWith('codec/') ||
    r.startsWith('race/') ||
    ['fragment.ts', 'sessionProducts.ts', 'ui/scan.ts', 'ui/scanStatus.ts', 'ui/race.ts'].includes(r)
  )
})

describe('labelClient isolation (21.2)', () => {
  it('finds the scanning and race modules', () => {
    const names = SCANNING_ENTRIES.map(rel)
    for (const r of ['fragment.ts', 'sessionProducts.ts', 'ui/scan.ts', 'ui/scanStatus.ts', 'ui/race.ts', 'race/readerSource.ts', 'reader/browser.ts', 'codec/message.ts']) {
      expect(names).toContain(r)
    }
    expect(existsSync(LABEL_CLIENT)).toBe(true)
  })

  it.each(SCANNING_ENTRIES.map(rel))('%s does not import labelClient, directly or transitively', (r) => {
    const reached = [...closure(path.join(SRC, r))].map(rel)
    expect(reached).not.toContain(rel(LABEL_CLIENT))
  })

  it('labelClient is imported only from web/src/ui/create/**', () => {
    const importers = SOURCES.filter((f) => specifiers(read(f)).some((s) => resolve(f, s) === LABEL_CLIENT))
    expect(importers.length).toBeGreaterThan(0)
    for (const f of importers) expect(path.relative(CREATE_DIR, f).startsWith('..'), rel(f)).toBe(false)
  })
})

describe('Fragment_Codec and sessionProducts imports (18.6, Decision 22)', () => {
  it('fragment.ts imports nothing', () => {
    expect(specifiers(read(path.join(SRC, 'fragment.ts')))).toEqual([])
  })

  it('sessionProducts.ts imports only ./config and ./fragment', () => {
    expect(specifiers(read(path.join(SRC, 'sessionProducts.ts'))).sort()).toEqual(['./config', './fragment'])
  })

  it('web/src/ui/race.ts does not import sessionProducts', () => {
    const reached = [...closure(path.join(SRC, 'ui', 'race.ts'))].map(rel)
    expect(reached).not.toContain('sessionProducts.ts')
  })
})

// URL rules (21.3). The Server_URL comes only from VITE_LABEL_SERVER_URL.
// - `run.app` (the Cloud Run host) appears in no file under web/src, outside comments, except
//   RUN_APP_EXCEPTIONS.
// - In non-test files, an `https://` URL outside comments is allowed only as a plain anchor
//   `href="https://…"` (not passed to fetch or new URL), and only in HTTPS_ANCHOR_FILES.
// - In test files, an `https://` URL outside comments has a reserved example host (RFC 2606:
//   `example`, `*.example`, `example.com`, `*.test`) or is one of the two site origins.
const RUN_APP_EXCEPTIONS: Record<string, string> = {
  'ui/__tests__/createConfig.test.ts':
    'inputs to parseServerUrl showing a Cloud Run-style URL is accepted; the app never uses them',
}
const HTTPS_ANCHOR_FILES: Record<string, string> = {
  'main.ts': "master's Vite starter landing page: anchor links to vite.dev, GitHub, Discord, X and Bluesky",
}
const TEST_ORIGINS = new Set(['example.vercel.app', 'tiennguyentony.github.io'])
const isReservedHost = (host: string) =>
  host === 'example' || host.endsWith('.example') || host === 'example.com' || host.endsWith('.example.com') || host.endsWith('.test')

// Built from parts so this file does not match its own check.
const RUN_APP_RE = new RegExp(['run', 'app'].join('\\.'), 'i')
const TEXT_FILES = ALL_FILES.filter((f) => /\.(ts|mts|js|mjs|css|html|json)$/.test(f))
const HTTPS_RE = /https:\/\/(?:[^\s'"`/@]*@)?([a-z0-9.-]+)/gi

describe('no hard-coded Label_Server URL in web/src (21.3)', () => {
  it.each(TEXT_FILES.map(rel))('%s', (r) => {
    const code = stripComments(read(path.join(SRC, r)))
    if (!(r in RUN_APP_EXCEPTIONS)) expect(RUN_APP_RE.test(code), `${r}: contains the Cloud Run host`).toBe(false)

    const urls = [...code.matchAll(HTTPS_RE)]
    if (isTest(path.join(SRC, r))) {
      for (const m of urls) {
        const host = m[1].toLowerCase()
        if (r in RUN_APP_EXCEPTIONS && RUN_APP_RE.test(host)) continue
        expect(TEST_ORIGINS.has(host) || isReservedHost(host), `${r}: https://${host}`).toBe(true)
      }
      return
    }
    for (const m of urls) {
      const before = code.slice(Math.max(0, m.index! - 6), m.index)
      expect(r in HTTPS_ANCHOR_FILES && before === 'href="', `${r}: https://${m[1]} outside an allowed anchor`).toBe(true)
    }
  })

  it('every exception names a file that exists', () => {
    for (const r of [...Object.keys(RUN_APP_EXCEPTIONS), ...Object.keys(HTTPS_ANCHOR_FILES)]) {
      expect(existsSync(path.join(SRC, r)), r).toBe(true)
    }
  })
})
