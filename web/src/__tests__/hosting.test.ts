import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import viteConfig from '../../vite.config'
// Hosting checks (create-label task 8.3, Requirements 24.2, 24.6, 24.7, 24.12; Decision 21).
// Until task 31 runs, one build serves GitHub Pages under /ShadowCode/ and Vercel at /.
const WEB = resolve(import.meta.dirname, '../..')
const REPO = resolve(WEB, '..')
const rel = (path: string) => relative(REPO, path).replaceAll('\\', '/')
const read = (path: string) => readFileSync(path, 'utf8')

type Header = { key: string; value: string }
type HeaderRule = { source: string; headers: Header[] }
type VercelConfig = { outputDirectory?: string; trailingSlash?: boolean; headers?: HeaderRule[] }

describe('vercel.json', () => {
  const config = JSON.parse(read(resolve(REPO, 'vercel.json'))) as VercelConfig
  const headersOn = (source: string) =>
    Object.fromEntries((config.headers ?? []).filter((r) => r.source === source).flatMap((r) => r.headers).map((h) => [h.key, h.value]))
  it('sends COOP same-origin and COEP require-corp on every path', () => {
    expect(headersOn('/(.*)')).toMatchObject({
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    })
  })
  it('serves pages with a trailing slash from web/dist', () => {
    expect(config.trailingSlash).toBe(true)
    expect(config.outputDirectory).toBe('web/dist')
  })
  it('caches the model bundles as immutable', () => {
    expect(headersOn('/models/(.*)')).toMatchObject({ 'Cache-Control': 'public, max-age=31536000, immutable' })
  })
})

describe('GitHub workflows', () => {
  const workflows = resolve(REPO, '.github/workflows')
  const ciPath = resolve(workflows, 'ci-web.yml')
  it('ci-web.yml exists', () => {
    expect(existsSync(ciPath)).toBe(true)
  })
  const ci = existsSync(ciPath) ? read(ciPath) : ''
  it('ci-web.yml runs on push and pull_request', () => {
    const on = /^on:\s*\n((?:[ \t]+.*\n?)*)/m.exec(ci)?.[1] ?? ''
    expect(on).toMatch(/^[ \t]+push:/m)
    expect(on).toMatch(/^[ \t]+pull_request:/m)
  })
  it('ci-web.yml runs npm test and npm run build', () => {
    expect(ci).toMatch(/^\s*-?\s*run:\s*npm test\s*$/m)
    expect(ci).toMatch(/^\s*-?\s*run:\s*npm run build\s*$/m)
  })
  it('ci-web.yml deploys nothing', () => {
    expect(ci).not.toContain('deploy-pages')
    expect(ci).not.toContain('upload-pages-artifact')
  })
  // deploy-web.yml (the GitHub Pages deploy) may still exist: Decision 21 keeps it until task 31,
  // which adds the "no workflow deploys to GitHub Pages" check here.
})

// HTML entries: the Vite inputs that exist now; scan/ and create/ join once their pages are added.
const HTML_ENTRIES = ['index.html', 'measure/index.html', 'race/index.html', 'scan/index.html', 'create/index.html', 'make/index.html']
  .map((p) => resolve(WEB, p))
  .filter((p) => existsSync(p))

function filesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = resolve(dir, e.name)
    return e.isDirectory() ? filesUnder(path) : [path]
  })
}
const isTest = (path: string) => /[\\/]__tests__[\\/]/.test(path) || /\.test\.[cm]?[jt]s$/.test(path)

describe('two hosts, one build (Decision 21)', () => {
  it("vite.config.ts keeps base './'", () => {
    expect(viteConfig).toMatchObject({ base: './' })
    expect(read(resolve(WEB, 'vite.config.ts'))).toMatch(/base:\s*'\.\/'/)
  })
  // A string literal that starts with a root-absolute site path breaks under /ShadowCode/ on GitHub Pages.
  const ROOT_ABSOLUTE = /(['"`])\/(?:models|premade|samples|assets|race|scan|create|measure|make|artwork)\//
  const files = [...filesUnder(resolve(WEB, 'src')).filter((p) => !isTest(p)), ...HTML_ENTRIES]
  it.each(files.map(rel))('%s has no root-absolute site path', (file) => {
    const hits = read(resolve(REPO, file))
      .split(/\r?\n/)
      .flatMap((line, i) => (ROOT_ABSOLUTE.test(line) ? [`${file}:${i + 1}: ${line.trim()}`] : []))
    expect(hits).toEqual([])
  })
})

// Module graph from each HTML entry's <script src>, following relative imports only
// (bare specifiers such as 'onnxruntime-web' and 'jsqr' are bundled from node_modules).
const IMPORT_SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"`])([^'"`]+)\1/g
function resolveModule(from: string, specifier: string): string | undefined {
  const base = specifier.startsWith('/') ? resolve(WEB, '.' + specifier) : resolve(dirname(from), specifier)
  const stem = base.replace(/\.js$/, '')
  return [base, stem + '.ts', stem + '.js', resolve(base, 'index.ts')].find((p) => /\.[cm]?[jt]s$/.test(p) && existsSync(p))
}
function moduleGraph(entries: string[]): string[] {
  const seen = new Set<string>()
  const queue = [...entries]
  while (queue.length > 0) {
    const file = queue.shift()!
    if (seen.has(file)) continue
    seen.add(file)
    for (const [, , spec] of read(file).matchAll(IMPORT_SPECIFIER)) {
      if (!spec.startsWith('.') && !spec.startsWith('/')) continue
      const next = resolveModule(file, spec)
      if (next) queue.push(next)
    }
  }
  return [...seen]
}
function scriptSources(htmlPath: string): string[] {
  const html = read(htmlPath)
  return [...html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/g)]
    .map(([, src]) => resolveModule(htmlPath, src))
    .filter((p): p is string => p !== undefined)
}

describe('every subresource is same-origin (Requirement 24.7)', () => {
  const ABSOLUTE_LOADS = [
    /\bsrc\s*=\s*["']?\s*https?:/i,
    /<link\b[^>]*\bhref\s*=\s*["']?\s*https?:/i,
    /\bimport\b[^;\n]*["'`(]\s*https?:/i,
    /@import\s+(?:url\()?\s*["']?\s*https?:/i,
  ]
  it('finds the HTML entries that exist', () => {
    expect(HTML_ENTRIES.map(rel)).toEqual(expect.arrayContaining(['web/index.html', 'web/measure/index.html', 'web/race/index.html']))
  })
  it.each(HTML_ENTRIES.map(rel))('%s loads no http:// or https:// URL', (file) => {
    const hits = read(resolve(REPO, file))
      .split(/\r?\n/)
      .flatMap((line, i) => (ABSOLUTE_LOADS.some((re) => re.test(line)) ? [`${file}:${i + 1}: ${line.trim()}`] : []))
    expect(hits).toEqual([])
  })

  // A fetch of a literal absolute URL; fetch(serverUrl(...)) and fetch(url) of a page-relative URL pass.
  const ABSOLUTE_FETCH = /\bfetch\s*\(\s*(?:new\s+URL\s*\(\s*)?["'`]https?:/i
  const ABSOLUTE_IMPORT = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)["'`]https?:/i
  const modules = moduleGraph(HTML_ENTRIES.flatMap(scriptSources))
  it('follows each entry into its modules', () => {
    expect(modules.map(rel)).toEqual(
      expect.arrayContaining(['web/src/main.ts', 'web/src/ui/measure.ts', 'web/src/ui/race.ts', 'web/src/race/readerSource.ts']),
    )
  })
  it.each(modules.map(rel).sort())('%s fetches and imports no absolute URL', (file) => {
    const hits = read(resolve(REPO, file))
      .split(/\r?\n/)
      .flatMap((line, i) => (ABSOLUTE_FETCH.test(line) || ABSOLUTE_IMPORT.test(line) ? [`${file}:${i + 1}: ${line.trim()}`] : []))
    expect(hits).toEqual([])
  })
})
