import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import viteConfig from '../../../vite.config'
import { BUNDLE_ID } from '../../race/readerSource'
import { modelUrl, premadeUrl, siteRootFrom } from '../siteRoot'

// Two hosts, one build (create-label task 6.1, Decision 21, Requirement 24.12): the same dist/
// serves GitHub Pages under /ShadowCode/, Vercel at / and vite preview at /.
const WEB = resolve(import.meta.dirname, '../../..')
const BUNDLE = '20261129-0c5d0ac'

const HOSTS = [
  { name: 'GitHub Pages', root: 'https://tiennguyentony.github.io/ShadowCode/' },
  { name: 'Vercel', root: 'https://example.vercel.app/' },
  { name: 'vite preview', root: 'http://localhost:4173/' },
]

describe('siteRoot helpers from measure/', () => {
  for (const { name, root } of HOSTS) {
    describe(name, () => {
      const site = siteRootFrom('../', root + 'measure/')

      it('resolves the site root', () => {
        expect(site.href).toBe(root)
      })

      it('builds the model bundle URL under the site root', () => {
        expect(modelUrl(BUNDLE, site)).toBe(root + 'models/' + BUNDLE + '/')
      })

      it('builds pre-made label URLs under the site root', () => {
        expect(premadeUrl(1001, 'label.png', site)).toBe(root + 'premade/1001/label.png')
        expect(premadeUrl('1003', 'label.json', site)).toBe(root + 'premade/1003/label.json')
      })

      it('stays same-origin', () => {
        expect(new URL(modelUrl(BUNDLE, site)).origin).toBe(new URL(root).origin)
        expect(new URL(premadeUrl(1002, 'label.png', site)).origin).toBe(new URL(root).origin)
      })
    })
  }
})

describe('pages and build config', () => {
  it('measure/index.html declares the site root one level up', () => {
    const html = readFileSync(resolve(WEB, 'measure/index.html'), 'utf8')
    expect(html).toContain('<meta name="tilemark-site-root" content="../" />')
  })

  it("vite.config.ts keeps base './'", () => {
    expect(viteConfig).toMatchObject({ base: './' })
  })
})

describe("readerSource.ts's ../models/ rule from race/ (and scan/)", () => {
  const source = readFileSync(resolve(WEB, 'src/race/readerSource.ts'), 'utf8')

  it('builds the bundle URL relative to the page', () => {
    expect(source).toContain('new URL(`../models/${BUNDLE_ID}/`, globalThis.location.href)')
    expect(BUNDLE_ID).toBe(BUNDLE)
  })

  for (const { name, root } of HOSTS) {
    for (const page of ['race/', 'scan/']) {
      it(`resolves under the site root on ${name} from ${page}`, () => {
        expect(new URL(`../models/${BUNDLE_ID}/`, root + page).href).toBe(root + 'models/' + BUNDLE + '/')
      })
    }
  }
})
