// Landing (web-ui spec task 3, Requirements 2.1 to 2.4).
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const WEB = resolve(import.meta.dirname, '../../..')
const read = (rel: string) => readFileSync(resolve(WEB, rel), 'utf8')
const html = read('index.html')
const main = read('src/main.ts')
const style = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1].replace(/\/\*[\s\S]*?\*\//g, '')).join('\n')

describe('Landing content (2.1, 2.3)', () => {
  it('has the headline, the two sentences and the actions', () => {
    expect(html).toContain('<h1>No barcode on the box.<br />It reads anyway</h1>')
    expect(html).toContain(
      'Tilemark hides a product ID in the label artwork and repeats it across the whole package. A phone camera reads it from any side, even from part of the box.',
    )
    expect(html).toMatch(/<a class="tm-button tm-button--primary" href="\.\/scan\/">Scan<\/a>/)
    expect(html).toMatch(/<a class="tm-button tm-button--secondary" href="\.\/make\/">Make a label<\/a>/)
    expect(html.match(/tm-button--primary/g)).toHaveLength(1)
  })

  it('has both "No printer?" lines', () => {
    expect(html).toContain('No printer? Make a label on a laptop, then scan the laptop screen with your phone')
    expect(html).toContain('No printer? Make a label here, then open Tilemark on your phone and scan this screen')
  })

  it('captions the label and loads it only from label-1001.png', () => {
    expect(html).toContain('ID 1001 · hidden in every 50 mm tile')
    expect(html).toMatch(/<figure class="label" id="label" hidden>/)
    expect(main).toContain("'label-1001.png'")
    expect(main).toContain('cropMarksHtml')
  })

  // web-ui task 11: the Landing label is the pre-made label for ID 1001, copied unchanged.
  it('public/label-1001.png is premade/1001/label.png byte for byte, a 114 : 149 PNG', () => {
    const label = readFileSync(resolve(WEB, 'public/label-1001.png'))
    expect(label.equals(readFileSync(resolve(WEB, 'public/premade/1001/label.png')))).toBe(true)
    expect(label.subarray(1, 4).toString('latin1')).toBe('PNG')
    expect(label.readUInt32BE(16) / label.readUInt32BE(20)).toBeCloseTo(114 / 149, 2)
  })

  it('switches to two columns at 900 px', () => {
    expect(style).toContain('@media (min-width: 900px)')
  })
})

describe('Vite starter removed (2.4)', () => {
  it('has no starter files', () => {
    for (const f of ['src/counter.ts', 'src/style.css', 'src/assets/hero.png', 'src/assets/vite.svg', 'src/assets/typescript.svg', 'public/icons.svg']) {
      expect(existsSync(resolve(WEB, f)), f).toBe(false)
    }
  })

  it('has no starter content', () => {
    for (const text of ['Get started', 'counter', 'vite.dev', 'Vite logo', 'icons.svg', 'hero', '<title>web</title>']) {
      expect(html + main).not.toContain(text)
    }
  })

  it('page styles use only tokens', () => {
    expect(style).not.toMatch(/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(/i)
    // No literal px outside calc() of a token; media queries cannot read variables, so 900 px stays.
    expect(style.replace(/calc\([^;]*\)/g, '').replace(/@media \(min-width: 900px\)/g, '')).not.toMatch(/\d+px/)
  })
})
