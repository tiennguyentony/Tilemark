// Scan_Page unit tests (create-label task 18.10, Requirements 19.1, 19.8, 19.9; Decision 22).
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import viteConfig from '../../../vite.config'
import { PRODUCTS } from '../../config'
import { formatFragment } from '../../fragment'
import { sessionProducts } from '../../sessionProducts'
import { scanStatusLines, type ScanLine, type ScanStatusInput } from '../scanStatus'

const WEB = resolve(import.meta.dirname, '../../..')
const read = (rel: string) => readFileSync(resolve(WEB, rel), 'utf8')

const IMPORT_RE = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g
const specifiers = (src: string) => [...src.matchAll(IMPORT_RE)].map((m) => m[1] ?? m[2] ?? m[3])
const stripComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

const FRAGMENT_ID = 4242
const FRAGMENT_NAME = 'Moon & Salt Crisps'
const base = sessionProducts('')
const withFragment = sessionProducts(formatFragment(FRAGMENT_ID, FRAGMENT_NAME))

const ready = { kind: 'ready' } as const
const texts = (lines: readonly ScanLine[]) => lines.map((l) => l.text)
const lines = (input: Partial<ScanStatusInput>) =>
  scanStatusLines({ shownId: null, hint: null, nameOf: base.nameOf, readerState: ready, ...input })

describe('scanStatusLines (19.1, 19.8)', () => {
  it('shows the config.ts name and ID for a base product', () => {
    const p = PRODUCTS[0]
    expect(lines({ shownId: p.id })).toEqual([
      { kind: 'product', text: p.name },
      { kind: 'id', text: `ID ${p.id}` },
    ])
  })

  it('shows the Fragment name and ID for the Fragment product', () => {
    expect(lines({ shownId: FRAGMENT_ID, nameOf: withFragment.nameOf })).toEqual([
      { kind: 'product', text: FRAGMENT_NAME },
      { kind: 'id', text: `ID ${FRAGMENT_ID}` },
    ])
  })

  it('shows only ID <n> for an unknown Shown_Product', () => {
    expect(lines({ shownId: 777 })).toEqual([{ kind: 'id', text: 'ID 777' }])
  })

  it('shows a hint with the missing tag ids', () => {
    expect(lines({ hint: 'show all four corners', missingTags: [1, 3] })).toContainEqual({
      kind: 'hint',
      text: 'Show all four corners (missing tag 1, 3)',
    })
    expect(lines({ hint: 'closer' })).toContainEqual({ kind: 'hint', text: 'Closer' })
  })

  it('shows no product name before a confirmed read, even with a parsed Fragment', () => {
    expect(withFragment.fragmentProduct).toEqual({ id: FRAGMENT_ID, name: FRAGMENT_NAME })
    const names = [FRAGMENT_NAME, ...PRODUCTS.map((p) => p.name)]
    for (const readerState of [ready, { kind: 'loading' } as const, { kind: 'error', message: 'x' } as const]) {
      for (const hint of [null, 'closer', 'show all four corners'] as const) {
        const out = texts(lines({ hint, missingTags: [2], nameOf: withFragment.nameOf, readerState }))
        for (const text of out) for (const name of names) expect(text).not.toContain(name)
        expect(out.some((t) => t.startsWith('ID '))).toBe(false)
      }
    }
    expect(lines({ nameOf: withFragment.nameOf })).toEqual([{ kind: 'status', text: 'Show the label to the camera' }])
  })

  it('shows the loading line while the reader loads', () => {
    expect(lines({ readerState: { kind: 'loading' } })).toEqual([{ kind: 'status', text: 'Loading reader' }])
  })

  it('shows the reader error without a trailing period', () => {
    expect(lines({ readerState: { kind: 'error', message: 'Model fetch failed.' } })).toEqual([
      { kind: 'error', text: 'Reader error: Model fetch failed' },
    ])
    expect(lines({ readerState: { kind: 'error', message: '' } })).toEqual([{ kind: 'error', text: 'Reader error' }])
  })

  it('writes one-line copy without exclamation marks or trailing periods', () => {
    const all = [
      ...lines({ shownId: 1001, hint: 'farther' }),
      ...lines({ readerState: { kind: 'loading' } }),
      ...lines({ readerState: { kind: 'error', message: 'boom...' } }),
      ...lines({}),
    ]
    for (const { text } of all) {
      expect(text).not.toMatch(/!/)
      expect(text).not.toMatch(/\.$/)
    }
  })
})

describe('Scan_Page imports (Decision 22)', () => {
  it('scan.ts imports only the allowed modules and none of the race logic', () => {
    const src = read('src/ui/scan.ts')
    expect(specifiers(src).sort()).toEqual(
      ['../race/readerSource', '../race/tileReader', '../scanner/scanner', '../sessionProducts', './scanStatus'].sort(),
    )
    for (const banned of ['../race/race', '../race/qrText', '../race/frameRate', './race']) {
      expect(specifiers(src)).not.toContain(banned)
    }
    expect(src).toMatch(/import type \{[^}]*\} from '\.\.\/race\/tileReader'/)
  })

  it('scan.ts never rewrites its own URL', () => {
    const code = stripComments(read('src/ui/scan.ts'))
    expect(code).not.toMatch(/location\.(replace|assign)\b|history\.\w*State\b/)
  })

  it('scanStatus.ts imports types only and uses no DOM', () => {
    const src = read('src/ui/scanStatus.ts')
    const imports = [...src.matchAll(/^\s*import\b.*$/gm)].map((m) => m[0].trim())
    expect(imports.length).toBeGreaterThan(0)
    for (const line of imports) expect(line).toMatch(/^import type /)
    expect(specifiers(src).sort()).toEqual(['../race/tileReader', '../sessionProducts'])
    const code = stripComments(src)
    for (const word of ['window', 'document', 'navigator', 'location']) {
      expect(new RegExp(`\\b${word}\\b`).test(code), `scanStatus.ts uses ${word}`).toBe(false)
    }
  })

  it('scan.ts and scanStatus.ts hold no product name', () => {
    for (const file of ['src/ui/scan.ts', 'src/ui/scanStatus.ts']) {
      const src = read(file)
      for (const p of PRODUCTS) expect(src.includes(p.name), `${file} contains "${p.name}"`).toBe(false)
      expect(src).not.toMatch(/Product 100\d/)
    }
  })
})

describe('Scan_Page entry (19.9)', () => {
  const html = read('scan/index.html')

  it('vite.config.ts has a scan input pointing at scan/index.html', () => {
    const input = (viteConfig as { build: { rollupOptions: { input: Record<string, string> } } }).build.rollupOptions.input
    expect(input.scan).toBe(resolve(WEB, 'scan/index.html'))
    expect(viteConfig).toMatchObject({ base: './' })
  })

  it('scan/index.html holds no product name', () => {
    for (const p of PRODUCTS) expect(html.includes(p.name), `contains "${p.name}"`).toBe(false)
    expect(html).not.toMatch(/Product 100\d/)
  })

  it('scan/index.html is dark only with theme-color #101214', () => {
    expect(html).toMatch(/<meta name="color-scheme" content="dark"|color-scheme:\s*dark/)
    expect(html).toContain('<meta name="theme-color" content="#101214" />')
  })

  it('scan/index.html links tokens.css before any other CSS', () => {
    const firstLink = html.match(/<link[^>]*rel="stylesheet"[^>]*>/)
    expect(firstLink?.[0]).toContain('href="../src/ui/tokens.css"')
    expect(html.indexOf(firstLink![0])).toBeLessThan(html.indexOf('<style'))
  })

  it('scan/index.html has the elements scan.ts uses', () => {
    expect(html).toMatch(/<video id="video"[^>]*\bautoplay\b[^>]*\bplaysinline\b[^>]*\bmuted\b/)
    for (const id of ['status', 'hint', 'error', 'debug']) expect(html).toContain(`<div id="${id}"`)
    expect(html).toContain('<script type="module" src="../src/ui/scan.ts"></script>')
  })

  // web-ui task 1 restored the handoff's @font-face rules, whose URLs are /fonts/… in public/.
  // Vite rewrites a public-folder URL in CSS relative to the built CSS file when base is './'
  // (dist/assets/*.css gets url(../fonts/…)), so the build still works under /ShadowCode/.
  // Any other root-absolute url() is still refused.
  it('tokens.css has no root-absolute url() except the public /fonts/ files', () => {
    const css = read('src/ui/tokens.css')
    const urls = [...css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)].map((m) => m[1])
    for (const url of urls.filter((u) => u.startsWith('/'))) expect(url).toMatch(/^\/fonts\/[a-z0-9-]+\.woff2$/)
  })
})
