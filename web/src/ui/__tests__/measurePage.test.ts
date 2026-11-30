// Camera check page (web-ui spec task 6, Requirement 5.1).
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const WEB = resolve(import.meta.dirname, '../../..')
const read = (rel: string) => readFileSync(resolve(WEB, rel), 'utf8')
const html = read('measure/index.html')
const ts = read('src/ui/measure.ts')
const style = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1].replace(/\/\*[\s\S]*?\*\//g, '')).join('\n')
const body = html.slice(html.indexOf('<body>'))

describe('Camera check page (5.1)', () => {
  it('has the wordmark row with "Camera check" on the right', () => {
    expect(ts).toContain("mountWordmark($('wordmark'), { home: '../', pageName: 'Camera check' })")
    expect(body).toContain('<div id="wordmark"></div>')
  })

  it('uses tokens only', () => {
    expect(style).not.toMatch(/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(/i)
    expect(style.replace(/calc\([^;]*\)/g, '').replace(/@media \(min-width: 900px\)/g, '')).not.toMatch(/\d+px/)
    expect(ts).not.toMatch(/'#[0-9a-f]{3,8}'/i)
  })

  it('every control is a token button or input (44 px and up)', () => {
    for (const m of body.matchAll(/<button [^>]*>/g)) expect(m[0]).toMatch(/class="tm-button tm-button--(secondary|text|primary)"/)
    expect(body).toMatch(/<select class="tm-input" id="camera">/)
    expect(body).toMatch(/<label class="tm-label" for="camera">Camera<\/label>/)
  })

  it('has plain labels without colons or pipes', () => {
    const text = body.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ')
    expect(text).not.toMatch(/:|\|/)
  })

  it('uses the shared camera error copy', () => {
    expect(ts).toContain("from './cameraErrors'")
    expect(ts).toContain('showCameraError(cameraErrorCopy(e))')
    expect(ts).toContain('showCameraError(cameraUnavailableCopy(')
  })
})
