// Crop marks (web-ui spec task 2.2).
// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CORNERS, cropMarksHtml, wrapInCropMarks } from '../cropMarks'

const css = readFileSync(resolve(import.meta.dirname, '../base.css'), 'utf8')

describe('cropMarksHtml', () => {
  it('draws one horizontal and one vertical mark per corner around the body', () => {
    const html = cropMarksHtml('<img alt="">', { label: 'A "marked" label' })
    for (const c of CORNERS) {
      expect(html).toContain(`tm-crop__mark--${c} tm-crop__mark--h`)
      expect(html).toContain(`tm-crop__mark--${c} tm-crop__mark--v`)
    }
    expect(html.match(/tm-crop__mark /g)).toHaveLength(8)
    expect(html).toContain('role="img" aria-label="A &quot;marked&quot; label"')
    expect(html).toContain('<div class="tm-crop__body"><img alt=""></div>')
  })

  it('has a muted variant and page classes', () => {
    expect(cropMarksHtml('', { muted: true, className: 'big' })).toMatch(/^<div class="tm-crop tm-crop--muted big">/)
  })

  it('wrapInCropMarks moves an element into a frame in place', () => {
    document.body.innerHTML = '<main><img id="x" alt=""></main>'
    const img = document.getElementById('x')!
    const frame = wrapInCropMarks(img, { label: 'Label' })
    expect(frame.parentElement?.tagName).toBe('MAIN')
    expect(frame.querySelector('.tm-crop__body')?.firstElementChild).toBe(img)
    expect(frame.querySelectorAll('.tm-crop__mark')).toHaveLength(8)
  })
})

describe('crop-mark geometry in base.css', () => {
  it('marks are 12 px by 1 px, starting 4 px outside each corner of a 16 px padded frame', () => {
    expect(css).toMatch(/\.tm-crop \{[^}]*--tm-crop-gap: var\(--tm-space-4\);[^}]*padding: var\(--tm-crop-gap\);/)
    expect(css).toMatch(/\.tm-crop__mark--h \{ width: var\(--tm-space-3\); height: 1px; \}/)
    expect(css).toMatch(/\.tm-crop__mark--v \{ width: 1px; height: var\(--tm-space-3\); \}/)
    // gap 16 - mark 12 = 4 px from the corner; each mark lies on the preview's edge line.
    expect(css).toMatch(/\.tm-crop__mark--tl\.tm-crop__mark--h \{ left: 0; top: var\(--tm-crop-gap\); \}/)
    expect(css).toMatch(/\.tm-crop__mark--br\.tm-crop__mark--v \{ right: var\(--tm-crop-gap\); bottom: 0; \}/)
  })
})
