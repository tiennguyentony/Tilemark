// Design foundation (web-ui spec task 1, Requirements 1.1 to 1.6).
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const WEB = resolve(import.meta.dirname, '../../..')
const REPO = resolve(WEB, '..')
const read = (rel: string) => readFileSync(resolve(WEB, rel), 'utf8')

/** The pages in scope of the web-ui spec, with their titles (Requirement 1.4). */
const PAGES: ReadonlyArray<{ html: string; title: string; css: string }> = [
  { html: 'index.html', title: 'Tilemark', css: './src/ui/' },
  { html: 'scan/index.html', title: 'Tilemark · Scan', css: '../src/ui/' },
  { html: 'make/index.html', title: 'Tilemark · Make a label', css: '../src/ui/' },
  { html: 'measure/index.html', title: 'Tilemark · Camera check', css: '../src/ui/' },
]

/** CSS without comments. */
const stripCss = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '')
/** Hard-coded colours: hex, rgb(), hsl() or a named colour other than transparent / currentColor. */
const HARD_COLOUR = /#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(|:\s*(?:black|white|red|grey|gray)\b/i

describe('tokens.css (1.1)', () => {
  it('is the handoff file byte for byte', () => {
    expect(read('src/ui/tokens.css')).toBe(readFileSync(resolve(REPO, 'design/tilemark-design/tokens.css'), 'utf8'))
  })
})

describe('fonts (1.3)', () => {
  const css = read('src/ui/tokens.css')
  const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => m[1])

  it('declares Plex Sans and Plex Mono at 400 and 500 with font-display: swap', () => {
    const keys = faces.map((f) => `${f.match(/font-family:\s*"([^"]+)"/)?.[1]} ${f.match(/font-weight:\s*(\d+)/)?.[1]}`)
    expect(keys.sort()).toEqual(['IBM Plex Mono 400', 'IBM Plex Mono 500', 'IBM Plex Sans 400', 'IBM Plex Sans 500'])
    for (const f of faces) expect(f).toMatch(/font-display:\s*swap/)
  })

  it('every font URL is a WOFF2 file in public/', () => {
    for (const f of faces) {
      const url = f.match(/url\("([^"]+)"\)/)?.[1]
      expect(url).toMatch(/^\/fonts\/.+-latin\.woff2$/)
      const file = resolve(WEB, 'public', url!.slice(1))
      expect(existsSync(file), file).toBe(true)
      expect(readFileSync(file).subarray(0, 4).toString('latin1')).toBe('wOF2')
    }
  })

  it('ships the SIL Open Font License text', () => {
    const ofl = read('public/licenses/IBM-Plex-OFL.txt')
    expect(ofl).toContain('SIL OPEN FONT LICENSE Version 1.1')
    expect(ofl).toContain('IBM Plex Sans')
    expect(ofl).toContain('IBM Plex Mono')
  })
})

describe('base.css (1.2, 1.5, 1.6)', () => {
  const css = stripCss(read('src/ui/base.css'))

  it('uses no hard-coded colour', () => {
    expect(css).not.toMatch(HARD_COLOUR)
  })

  it('has the 2 px accent focus ring on :focus-visible', () => {
    expect(css).toMatch(/:focus-visible\s*\{\s*outline:\s*2px solid var\(--tm-accent\);\s*outline-offset:\s*2px;\s*\}/)
  })

  it('declares transitions only inside prefers-reduced-motion: no-preference', () => {
    const outside = css.replace(/@media \(prefers-reduced-motion: no-preference\)\s*\{[\s\S]*?\n\}/g, '')
    expect(outside).not.toMatch(/transition\s*:(?!\s*none)/)
    expect(outside).not.toMatch(/animation\s*:(?!\s*none)/)
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/)
  })

  it('makes buttons and inputs at least the touch size', () => {
    expect(css).toMatch(/\.tm-button\s*\{[^}]*min-height:\s*var\(--tm-control\)/)
    expect(css).toMatch(/\.tm-input\s*\{[^}]*min-height:\s*var\(--tm-control\)/)
    expect(css).toMatch(/\.tm-wordmark\s*\{[^}]*min-height:\s*var\(--tm-touch\)/)
  })
})

describe('pages in scope (1.2, 1.4)', () => {
  for (const page of PAGES) {
    describe(page.html, () => {
      const present = existsSync(resolve(WEB, page.html))
      it.runIf(present)('is dark only, with theme-color #101214 and its title', () => {
        const html = read(page.html)
        expect(html).toContain('<meta name="color-scheme" content="dark" />')
        expect(html).toContain('<meta name="theme-color" content="#101214" />')
        expect(html).toContain(`<title>${page.title}</title>`)
      })

      it.runIf(present)('links tokens.css, then base.css, before any other CSS', () => {
        const html = read(page.html)
        const links = [...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*>/g)].map((m) => m[0])
        expect(links[0]).toContain(`href="${page.css}tokens.css"`)
        expect(links[1]).toContain(`href="${page.css}base.css"`)
        const style = html.indexOf('<style')
        if (style >= 0) expect(html.indexOf(links[1])).toBeLessThan(style)
      })
    })
  }
})
