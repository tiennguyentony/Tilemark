// Scanner_URL keeps its Fragment (create-label task 22, Requirements 17.5, 17.7, 17.8, 18.2,
// 24.12; Decisions 5 and 22).
// **Validates: Requirements 17.5, 17.7, 17.8, 18.2, 24.12**
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { FRAGMENT_MAX_ID, FRAGMENT_MAX_NAME_LENGTH, formatFragment, parseFragment } from '../../../fragment'
import { siteRootFrom } from '../../siteRoot'
import { SCANNER_PATH } from '../config'
import { scannerUrl } from '../qr'

const WEB = resolve(import.meta.dirname, '../../../..')
const REPO = resolve(WEB, '..')
const rel = (abs: string) => relative(REPO, abs).replace(/\\/g, '/')

// ---------------------------------------------------------------------------
// The built Scanner_URL
// ---------------------------------------------------------------------------

/** Create_Screen base URLs on each host, and the Scan_Page URL each one must link to. */
const BASES: readonly (readonly [string, string])[] = [
  ['https://example.vercel.app/create/', 'https://example.vercel.app/scan/'],
  ['https://tiennguyentony.github.io/ShadowCode/create/', 'https://tiennguyentony.github.io/ShadowCode/scan/'],
  ['http://localhost:5173/create/', 'http://localhost:5173/scan/'],
]

const productId = fc.oneof(
  fc.integer({ min: 1, max: FRAGMENT_MAX_ID }),
  fc.constantFrom(1, 1001, 1002, 1003, FRAGMENT_MAX_ID),
)
const codePoint = fc.oneof(
  fc.constantFrom('&', '=', '#', '%', '+', ' ', '?', '/', 'é', '😀', '中'),
  fc.string({ unit: 'binary-ascii', minLength: 1, maxLength: 1 }),
  fc.string({ unit: 'binary', minLength: 1, maxLength: 1 }),
)
const productName = fc
  .array(codePoint, { minLength: 1, maxLength: FRAGMENT_MAX_NAME_LENGTH })
  .map((cps) => cps.join(''))

describe('scannerUrl keeps the Fragment under both hosts (17.5, 18.2, 24.12)', () => {
  it('resolves to <site root>scan/ and ends with formatFragment(id, name)', () => {
    fc.assert(
      fc.property(fc.constantFrom(...BASES), productId, productName, ([base, scanPage], id, name) => {
        // The create page's tilemark-site-root meta content is '../'.
        const result = scannerUrl(id, name, siteRootFrom('../', base))
        const fragment = formatFragment(id, name)
        expect(result.endsWith(fragment)).toBe(true)
        expect(result.slice(0, result.length - fragment.length)).toBe(scanPage)
        const url = new URL(result)
        expect(url.origin + url.pathname).toBe(scanPage)
        expect(parseFragment(url.hash)).toEqual({ id, name })
      }),
      { numRuns: 300, seed: 0x22 },
    )
  })
})

// ---------------------------------------------------------------------------
// Nothing in front of or on the Scan_Page drops location.hash (17.7, 17.8)
// ---------------------------------------------------------------------------

const IMPORT_RE =
  /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g
const SCRIPT_SRC_RE = /<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/g
const stripComments = (src: string) =>
  src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

/** A relative import resolved to a file, or null for a package import. */
function resolveImport(fromFile: string, spec: string): string | null {
  if (!spec.startsWith('.')) return null
  const base = resolve(dirname(fromFile), spec)
  const candidates = [base, `${base}.ts`, `${base}.js`, resolve(base, 'index.ts'), resolve(base, 'index.js')]
  const hit = candidates.find((c) => existsSync(c) && statSync(c).isFile())
  if (!hit) throw new Error(`Cannot resolve import '${spec}' from ${rel(fromFile)}`)
  return hit
}

/** web/scan/index.html, web/src/ui/scan.ts and every module they import, transitively. */
function scanPageFiles(): string[] {
  const html = resolve(WEB, 'scan/index.html')
  const entry = resolve(WEB, 'src/ui/scan.ts')
  const seen = new Set<string>([html])
  const queue: string[] = [entry]
  for (const m of readFileSync(html, 'utf8').matchAll(SCRIPT_SRC_RE)) {
    const file = resolveImport(html, m[1].startsWith('.') ? m[1] : `./${m[1]}`)
    if (file) queue.push(file)
  }
  while (queue.length > 0) {
    const file = queue.pop()!
    if (seen.has(file)) continue
    seen.add(file)
    for (const m of readFileSync(file, 'utf8').matchAll(IMPORT_RE)) {
      const next = resolveImport(file, m[1] ?? m[2] ?? m[3])
      if (next) queue.push(next)
    }
  }
  const notFound = resolve(WEB, 'public/404.html')
  if (existsSync(notFound)) seen.add(notFound)
  return [...seen].sort()
}

/** URL-changing calls, each with its statement (up to the next ';' or line end). */
const NAVIGATION_RE =
  /\blocation\s*\.\s*(?:replace|assign)\s*\(|\blocation\s*\.\s*href\s*=(?!=)|\bhistory\s*\.\s*(?:replaceState|pushState)\s*\(/g

function navigationsWithoutHash(src: string): string[] {
  const code = stripComments(src)
  const found: string[] = []
  for (const m of code.matchAll(NAVIGATION_RE)) {
    const rest = code.slice(m.index)
    const end = rest.search(/;|\n/)
    const statement = end < 0 ? rest : rest.slice(0, end)
    if (!/\blocation\s*\.\s*hash\b/.test(statement)) found.push(statement.trim())
  }
  return found
}

interface VercelRoute {
  source: string
  destination?: string
}

describe('the Scan_Page route keeps location.hash (17.7, 17.8; Decision 5)', () => {
  const files = scanPageFiles()

  it('lists the files it checked', () => {
    const checked = files.map(rel)
    console.info(`Fragment check over:\n  ${checked.join('\n  ')}\n  vercel.json (redirects, rewrites)`)
    expect(checked).toContain('web/scan/index.html')
    expect(checked).toContain('web/src/ui/scan.ts')
    expect(checked).toContain('web/src/sessionProducts.ts')
    expect(checked).toContain('web/src/fragment.ts')
  })

  it('has no location.replace/assign/href= or history.replaceState/pushState that drops location.hash', () => {
    const offenders = files.flatMap((f) =>
      navigationsWithoutHash(readFileSync(f, 'utf8')).map((s) => `${rel(f)}: ${s}`),
    )
    expect(offenders).toEqual([])
  })

  it('the navigation check flags a call without location.hash and allows one with it', () => {
    expect(navigationsWithoutHash("location.replace('../scan/')")).toHaveLength(1)
    expect(navigationsWithoutHash("history.replaceState(null, '', url)")).toHaveLength(1)
    expect(navigationsWithoutHash("location.href = 'scan/'")).toHaveLength(1)
    expect(navigationsWithoutHash("location.replace('scan/' + location.hash)")).toEqual([])
    expect(navigationsWithoutHash("if (location.href === x) go()")).toEqual([])
  })

  it('vercel.json has no redirect or rewrite for /scan', () => {
    const vercel = JSON.parse(readFileSync(resolve(REPO, 'vercel.json'), 'utf8')) as {
      redirects?: VercelRoute[]
      rewrites?: VercelRoute[]
    }
    // A route can reach /scan when its source names it or holds a pattern (`(`, `:`, `*`).
    const routes = [...(vercel.redirects ?? []), ...(vercel.rewrites ?? [])]
    expect(routes.filter((r) => /scan|[(:*]/.test(r.source))).toEqual([])
  })
})

// ---------------------------------------------------------------------------
// One named Scanner_Path (Decision 5)
// ---------------------------------------------------------------------------

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const abs = resolve(dir, name)
    if (statSync(abs).isDirectory()) return name === '__tests__' ? [] : sourceFiles(abs)
    return /\.(ts|js)$/.test(name) ? [abs] : []
  })
}

describe('SCANNER_PATH (17.7; Decisions 5, 22)', () => {
  it("is defined only in web/src/ui/create/config.ts and equals 'scan/'", () => {
    const definers = sourceFiles(resolve(WEB, 'src'))
      .filter((f) => /\b(?:const|let|var)\s+SCANNER_PATH\b/.test(stripComments(readFileSync(f, 'utf8'))))
      .map(rel)
    expect(definers).toEqual(['web/src/ui/create/config.ts'])
    expect(SCANNER_PATH).toBe('scan/')
  })
})
