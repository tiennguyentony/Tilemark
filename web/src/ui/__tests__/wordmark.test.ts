// Wordmark (web-ui spec task 2.1, Requirement 1.7).
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { GLYPH_PATH, glyphSvg, wordmarkHtml, wordmarkRowHtml } from '../wordmark'

const WEB = resolve(import.meta.dirname, '../../..')

describe('wordmark', () => {
  it('draws the 16 px crop-mark glyph in currentColor with a 1 px stroke', () => {
    const svg = glyphSvg()
    expect(svg).toContain('width="16" height="16" viewBox="0 0 16 16"')
    expect(svg).toContain('stroke="currentColor" stroke-width="1"')
    expect(svg).toContain('aria-hidden="true"')
    expect(svg).toContain(`d="${GLYPH_PATH}"`)
  })

  it('links to Home with the word Tilemark', () => {
    const html = wordmarkHtml({ home: '../' })
    expect(html).toMatch(/^<a class="tm-wordmark" href="\.\.\/" aria-label="Tilemark home">/)
    expect(html).toContain('<span>Tilemark</span>')
  })

  it('draws the camera chip variant', () => {
    expect(wordmarkHtml({ home: '../', chip: true })).toContain('class="tm-wordmark tm-chip"')
  })

  it('puts an optional page name on the right, escaped', () => {
    expect(wordmarkRowHtml({ home: '../' })).not.toContain('tm-page-name')
    const row = wordmarkRowHtml({ home: '../', pageName: 'Camera <check>' })
    expect(row).toMatch(/<\/a><span class="tm-page-name">Camera &lt;check&gt;<\/span><\/header>$/)
  })

  it('favicon.svg is the glyph', () => {
    const svg = readFileSync(resolve(WEB, 'public/favicon.svg'), 'utf8')
    expect(svg).toContain(`d="${GLYPH_PATH}"`)
  })
})
