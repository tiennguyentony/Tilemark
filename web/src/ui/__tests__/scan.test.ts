// Scan page tests.
// First written for create-label task 18.10 (Requirements 19.1, 19.8, 19.9; Decision 22) against
// scanStatus.ts. The web-ui spec (task 4) replaced scanStatus.ts with scanState.ts; the create-label
// rules are kept here: the Fragment's product name shows on a confirmed read, no product name before
// one, no race logic imported, no URL rewriting, no product name in the page source.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import viteConfig from '../../../vite.config'
import { PRODUCTS } from '../../config'
import { formatFragment } from '../../fragment'
import { sessionProducts } from '../../sessionProducts'
import { cameraErrorCopy, cameraStoppedCopy } from '../cameraErrors'
import { INITIAL_SCAN_STATE, panelModel, scanReducer, type PanelModel, type ScanEvent, type ScanState } from '../scanState'

const WEB = resolve(import.meta.dirname, '../../..')
const read = (rel: string) => readFileSync(resolve(WEB, rel), 'utf8')

const IMPORT_RE = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g
const specifiers = (src: string) => [...src.matchAll(IMPORT_RE)].map((m) => m[1] ?? m[2] ?? m[3])
const stripComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

const FRAGMENT_ID = 4242
const FRAGMENT_NAME = 'Moon & Salt Crisps'
const withFragment = sessionProducts(formatFragment(FRAGMENT_ID, FRAGMENT_NAME))

const run = (events: ScanEvent[], from: ScanState = INITIAL_SCAN_STATE) => events.reduce(scanReducer, from)
const outline = { quad: [[0, 0], [10, 0], [10, 10], [0, 10]] as const, frame: { width: 100, height: 100 } }
const reading = run([
  { type: 'turnOn' },
  { type: 'readerReady', at: 0 },
  { type: 'cameraStarted', at: 1000 },
])
const texts = (m: PanelModel) =>
  [m.status?.text, m.readLine, m.product, m.readTime, m.hint, m.detail, m.technical, m.meta, m.button?.label].filter(
    (t): t is string => typeof t === 'string',
  )

describe('product names (create-label 19.1, 19.8)', () => {
  it('shows the config.ts name and ID for a base product', () => {
    const p = PRODUCTS[0]
    const s = run([{ type: 'confirmed', id: p.id, name: withFragment.nameOf(p.id), at: 1500, outline }], reading)
    const m = panelModel(s, { now: 2000 })
    expect(m.readLine).toBe(`Confirmed · ID ${p.id}`)
    expect(m.product).toBe(p.name)
  })

  it('shows the Fragment name and ID for the Fragment product', () => {
    const s = run([{ type: 'confirmed', id: FRAGMENT_ID, name: withFragment.nameOf(FRAGMENT_ID), at: 1500, outline }], reading)
    const m = panelModel(s, { now: 2000 })
    expect(m.readLine).toBe(`Confirmed · ID ${FRAGMENT_ID}`)
    expect(m.product).toBe(FRAGMENT_NAME)
  })

  it('shows only the ID for a confirmed ID without a name', () => {
    const s = run([{ type: 'confirmed', id: 777, name: undefined, at: 1500, outline }], reading)
    expect(panelModel(s, { now: 2000 }).product).toBeNull()
  })

  it('shows no product name or ID before a confirmed read, even with a parsed Fragment', () => {
    expect(withFragment.fragmentProduct).toEqual({ id: FRAGMENT_ID, name: FRAGMENT_NAME })
    const names = [FRAGMENT_NAME, ...PRODUCTS.map((p) => p.name)]
    const states: ScanState[] = [
      INITIAL_SCAN_STATE,
      run([{ type: 'turnOn' }]),
      run([{ type: 'turnOn' }, { type: 'cameraStarted', at: 0 }]),
      run([{ type: 'turnOn' }, { type: 'cameraFailed', error: cameraErrorCopy({ name: 'NotAllowedError', message: 'x' }) }]),
      reading,
      run([{ type: 'frame', outline, hint: 'closer' }], reading),
      run([{ type: 'frame', outline: null, hint: 'show all four corners' }], reading),
      run([{ type: 'streamEnded', error: cameraStoppedCopy() }], reading),
      run([{ type: 'readerFailed', technical: 'Error: x' }]),
    ]
    for (const s of states) {
      for (const text of texts(panelModel(s, { now: 5000, debug: 'bundle 20261129-0c5d0ac · reader wasm' }))) {
        for (const name of names) expect(text).not.toContain(name)
        expect(text).not.toMatch(/\bID \d/)
      }
    }
  })
})

describe('Scan page imports (create-label Decision 22)', () => {
  it('scan.ts imports none of the race logic', () => {
    const src = read('src/ui/scan.ts')
    for (const banned of ['../race/race', '../race/qrText', '../race/frameRate', './race']) {
      expect(specifiers(src)).not.toContain(banned)
    }
    expect(specifiers(src)).toContain('../race/readerSource')
    expect(src).toMatch(/import type \{[^}]*\} from '\.\.\/race\/tileReader'/)
  })

  it('scan.ts never rewrites its own URL', () => {
    const code = stripComments(read('src/ui/scan.ts'))
    expect(code).not.toMatch(/location\.(replace|assign)\b|history\.\w*State\b/)
  })

  it('scanState.ts imports types only and uses no DOM', () => {
    const src = read('src/ui/scanState.ts')
    const imports = [...src.matchAll(/^\s*import\b.*$/gm)].map((m) => m[0].trim())
    expect(imports.length).toBeGreaterThan(0)
    for (const line of imports) expect(line).toMatch(/^import type /)
    const code = stripComments(src)
    for (const word of ['window', 'document', 'navigator', 'location']) {
      expect(new RegExp(`\\b${word}\\b`).test(code), `scanState.ts uses ${word}`).toBe(false)
    }
  })

  it('scan.ts and scanState.ts hold no product name', () => {
    for (const file of ['src/ui/scan.ts', 'src/ui/scanState.ts']) {
      const src = read(file)
      for (const p of PRODUCTS) expect(src.includes(p.name), `${file} contains "${p.name}"`).toBe(false)
      expect(src).not.toMatch(/Product 100\d/)
    }
  })

  it('scan.ts inserts text with textContent, never innerHTML', () => {
    expect(stripComments(read('src/ui/scan.ts'))).not.toMatch(/innerHTML|insertAdjacentHTML|outerHTML/)
  })
})

describe('Scan page entry (create-label 19.9)', () => {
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
    for (const id of ['overlay', 'wordmark', 'panel', 'status', 'read-line', 'product', 'read-time', 'hint', 'detail', 'progress', 'technical', 'meta', 'action']) {
      expect(html, id).toContain(`id="${id}"`)
    }
    expect(html).toContain('<script type="module" src="../src/ui/scan.ts"></script>')
  })

  it('has no aim box or alignment guide, and no hard-coded colour in its styles (3.1)', () => {
    const style = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1].replace(/\/\*[\s\S]*?\*\//g, '')).join('\n')
    expect(style).not.toMatch(/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(/i)
    expect(html.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '')).not.toMatch(/\baim\b|bracket|reticle|guide/i)
    expect(style).toMatch(/video[^{]*\{[^}]*object-fit: cover/)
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
