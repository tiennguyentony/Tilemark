// Requirements 20.4, 20.6, 20.7 (create-label task 20.2): premade.ts lists 1001 to 1003, builds
// its URLs from the site root on both hosts, and loads name and bundle_id from the committed
// web/public/premade/<id>/label.json. A fetch that serves the committed files stands in for the
// same-origin site. decodePng.ts needs createImageBitmap and a canvas, so it is not run in Node.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { WEB_DIR } from '../../../reader/__tests__/fixtures'
import { productName } from '../../../config'
import { loadPreMade, parsePreMadeJson, preMadeDisplayName, preMadeUrls, PRE_MADE_IDS } from '../premade'

const ROOT = new URL('https://example.vercel.app/')
const PUBLIC_DIR = join(WEB_DIR, 'public')

/** Serves `<ROOT>/<path>` from web/public/<path>; 404 for anything else. */
const siteFetch = (async (input: RequestInfo | URL) => {
  const url = new URL(String(input))
  if (url.origin !== ROOT.origin) return new Response(null, { status: 404, statusText: 'Not Found' })
  try {
    return new Response(readFileSync(join(PUBLIC_DIR, ...url.pathname.split('/').filter(Boolean))))
  } catch {
    return new Response(null, { status: 404, statusText: 'Not Found' })
  }
}) as typeof fetch

describe('premade.ts', () => {
  it('lists 1001, 1002, 1003', () => {
    expect([...PRE_MADE_IDS]).toEqual([1001, 1002, 1003])
  })

  it('builds the file URLs from the site root on both hosts', () => {
    expect(preMadeUrls(1001, ROOT)).toEqual({
      png: 'https://example.vercel.app/premade/1001/label.png',
      json: 'https://example.vercel.app/premade/1001/label.json',
    })
    expect(preMadeUrls(1003, new URL('https://tiennguyentony.github.io/ShadowCode/')).png).toBe(
      'https://tiennguyentony.github.io/ShadowCode/premade/1003/label.png',
    )
  })

  it('rejects a label.json for another ID or without bundle_id', () => {
    expect(() => parsePreMadeJson(1001, { product_id: 1002, name: 'x', bundle_id: 'b' })).toThrow(/product_id 1002/)
    expect(() => parsePreMadeJson(1001, { product_id: 1001, name: 'x' })).toThrow(/bundle_id/)
  })

  it('prefers the config.ts name and falls back to the label.json name', () => {
    expect(preMadeDisplayName(1001, 'from json')).toBe(productName(1001))
    expect(preMadeDisplayName(4242, 'from json')).toBe('from json')
  })

  it.each([...PRE_MADE_IDS])('loads %i with bundle_id from its committed label.json', async (id) => {
    const json = JSON.parse(readFileSync(join(PUBLIC_DIR, 'premade', String(id), 'label.json'), 'utf8'))
    const label = await loadPreMade(id, ROOT, siteFetch)
    expect(label.productId).toBe(id)
    expect(label.bundleId).toBe(json.bundle_id)
    expect(label.productName).toBe(productName(id) ?? json.name)
    expect(label.png.size).toBe(readFileSync(join(PUBLIC_DIR, 'premade', String(id), 'label.png')).length)
  })

  it('fails with the URL when a file is missing', async () => {
    await expect(loadPreMade(1001, new URL('https://other.example/'), siteFetch)).rejects.toThrow(/premade\/1001\/label\.(json|png) failed with 404/)
  })
})
