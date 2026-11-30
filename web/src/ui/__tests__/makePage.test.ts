// Make a label page markup (web-ui spec tasks 5.2 to 5.4, Requirements 4.1 to 4.7).
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import viteConfig from '../../../vite.config'

const WEB = resolve(import.meta.dirname, '../../..')
const read = (rel: string) => readFileSync(resolve(WEB, rel), 'utf8')
const html = read('make/index.html')
const style = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1].replace(/\/\*[\s\S]*?\*\//g, '')).join('\n')
const screenStyle = style.replace(/@media print \{[\s\S]*$/, '')

describe('make page', () => {
  it('is a Vite input', () => {
    const input = (viteConfig as { build: { rollupOptions: { input: Record<string, string> } } }).build.rollupOptions.input
    expect(input.make).toBe(resolve(WEB, 'make/index.html'))
  })

  it('has the name field, three presets, the Upload tile and one Make label button (4.1)', () => {
    expect(html).toMatch(/<label class="tm-label" for="name">Product name<\/label>/)
    expect(html).toMatch(/<input class="tm-input" id="name"[^>]*maxlength="60"/)
    expect(html.match(/data-preset="\d"/g)).toHaveLength(3)
    for (const n of [1, 2, 3]) {
      expect(html).toContain(`../artwork/artwork-${n}.png`)
      expect(existsSync(resolve(WEB, `public/artwork/artwork-${n}.png`))).toBe(true)
    }
    expect(html).toMatch(/<input[^>]*type="file" accept="image\/png,image\/jpeg"/)
    expect(html).toContain('PNG or JPG')
    expect(html).toMatch(/id="submit" type="submit">Make label<\/button>/)
  })

  it('preset artworks are PNGs at 114 : 149', () => {
    for (const n of [1, 2, 3]) {
      const png = readFileSync(resolve(WEB, `public/artwork/artwork-${n}.png`))
      expect(png.subarray(1, 4).toString('latin1')).toBe('PNG')
      const w = png.readUInt32BE(16)
      const h = png.readUInt32BE(20)
      expect(w / h).toBeCloseTo(114 / 149, 2)
    }
  })

  it('has the marking and result copy (4.3, 4.4, 4.7)', () => {
    expect(html).toContain('<h1>Hiding the ID in your artwork</h1>')
    expect(html).toMatch(/role="progressbar" aria-label="Making the label"/)
    expect(html).toContain('<h1>Label ready</h1>')
    expect(html).toContain('They look the same. Only the marked one reads')
    expect(html).toMatch(/id="download" type="button">Download<\/button>/)
    expect(html).toMatch(/tm-button--secondary" id="print" type="button">Print<\/button>/)
    expect(html).toContain('No printer? Open Tilemark on your phone, tap Scan and point it at the marked label on this screen')
  })

  it('has one primary button per screen', () => {
    // Make label on the form, Download on the result; never both visible.
    expect(html.match(/tm-button--primary/g)).toHaveLength(2)
  })

  it('prints only the marked label at 114 x 149 mm', () => {
    expect(style).toMatch(/@media print \{[\s\S]*\.page \{ display: none; \}[\s\S]*width: 114mm; height: 149mm;/)
  })

  it('switches layout at 900 px and uses only tokens on screen', () => {
    expect(style).toContain('@media (min-width: 900px)')
    expect(screenStyle).not.toMatch(/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(/i)
    // Only 1 px and 2 px line widths are literal.
    expect(screenStyle.replace(/calc\([^;]*\)/g, '').replace(/@media \(min-width: 900px\)/g, '')).not.toMatch(/(?<![\d.])(?:[03-9]|\d{2,})px/)
    // Accent only for the focus ring here: nothing on this page means "the mark was seen".
    expect(screenStyle.replace(/outline: 2px solid var\(--tm-accent\)/g, '')).not.toContain('--tm-accent')
  })

  it('make.ts holds no mock copy outside the DEV branch and no innerHTML with service data', () => {
    const src = read('src/ui/make.ts')
    expect(html).not.toContain('Mock label service')
    expect(src.indexOf("'Mock label service'")).toBeGreaterThan(src.indexOf('if (import.meta.env.DEV'))
    // innerHTML only for cropMarksHtml('') frames and the qrSvg QR code.
    for (const m of src.matchAll(/innerHTML = (\w+)/g)) expect(['cropMarksHtml', 'qrSvg']).toContain(m[1])
  })
})

// web-ui task 15: a new label's ID reaches the phone's Scan page only through #id=…&name=….
describe('make page scan link (task 15)', () => {
  const src = read('src/ui/make.ts')
  it('has a phone link and a desktop QR code for the scan link', () => {
    expect(html).toMatch(/<a class="tm-button tm-button--text scan-here" id="scan-here" href="\.\.\/scan\/">Scan this label<\/a>/)
    expect(html).toContain('<div class="qr-box" id="qr-box"></div>')
    expect(html).toContain('<meta name="tilemark-site-root" content="../" />')
    expect(src).toContain("import { qrSvg, scannerUrl } from './create/qr'")
    expect(src).toContain('scanHere.href = url')
    expect(src).toContain('qrBox.innerHTML = qrSvg(url)')
  })

  it('the QR code uses tokens and is shown from 900 px only; the link on phone only', () => {
    expect(style).toMatch(/\.qr-bg \{ fill: var\(--tm-paper\); \}/)
    expect(style).toMatch(/\.qr-dark \{ fill: var\(--tm-bg-deep\); \}/)
    expect(style).toMatch(/\.scan-qr \{ display: none; \}/)
    expect(style).toMatch(/@media \(min-width: 900px\) \{[\s\S]*\.scan-here \{ display: none; \}[\s\S]*\.scan-qr \{/)
  })
})