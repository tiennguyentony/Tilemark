/**
 * The Pre_Made_Labels the Create_Screen offers when the Label_Server is unreachable or the build
 * has no Server_URL (create-label task 20.2, Requirements 20.4, 20.6, 20.7). The files are the
 * committed copies in `web/public/premade/<id>/` (`label.png`, `label.json`), fetched at run time
 * from the site root (same origin), so they work on GitHub Pages and on Vercel (Decision 21).
 *
 * `bundle_id` comes from each `label.json`. The display name is the app's name from
 * `web/src/config.ts` (`productName`) when it defines one for the ID, so the Result_View and the
 * Scan_Page show the same name; otherwise the `label.json` `name`.
 */
import { productName } from '../../config'
import { siteRoot, premadeUrl } from '../siteRoot'
import { PRE_MADE_IDS } from './config'

export { PRE_MADE_IDS }

/** A loaded Pre_Made_Label, in the shape of the Create_Screen's `result` state. */
export interface PreMadeLabel {
  readonly productId: number
  readonly productName: string
  readonly png: Blob
  readonly bundleId: string
}

/** The two file URLs of a Pre_Made_Label, relative to the site root. Pure. */
export function preMadeUrls(id: number, root: URL): { readonly png: string; readonly json: string } {
  return { png: premadeUrl(id, 'label.png', root), json: premadeUrl(id, 'label.json', root) }
}

/** The fields of `label.json` the Create_Screen uses. Throws when they are missing or name another ID. Pure. */
export function parsePreMadeJson(id: number, json: unknown): { readonly name: string; readonly bundleId: string } {
  const o = json as Record<string, unknown> | null
  if (typeof o !== 'object' || o === null) throw new Error(`premade/${id}/label.json is not an object`)
  if (o.product_id !== id) throw new Error(`premade/${id}/label.json has product_id ${String(o.product_id)}, expected ${id}`)
  if (typeof o.name !== 'string' || o.name === '') throw new Error(`premade/${id}/label.json has no name`)
  if (typeof o.bundle_id !== 'string' || o.bundle_id === '') throw new Error(`premade/${id}/label.json has no bundle_id`)
  return { name: o.name, bundleId: o.bundle_id }
}

/** The display name: `config.ts`'s name for the ID if it has one, else the `label.json` name. Pure. */
export function preMadeDisplayName(id: number, jsonName: string): string {
  return productName(id) ?? jsonName
}

async function fetchOk(url: string, fetchFn: typeof fetch): Promise<Response> {
  const res = await fetchFn(url)
  if (!res.ok) throw new Error(`GET ${url} failed with ${res.status} ${res.statusText}`)
  return res
}

/** Fetch one Pre_Made_Label's `label.json` and `label.png`. */
export async function loadPreMade(id: number, root: URL = siteRoot(), fetchFn: typeof fetch = fetch): Promise<PreMadeLabel> {
  const urls = preMadeUrls(id, root)
  const [jsonRes, pngRes] = await Promise.all([fetchOk(urls.json, fetchFn), fetchOk(urls.png, fetchFn)])
  const { name, bundleId } = parsePreMadeJson(id, await jsonRes.json())
  return { productId: id, productName: preMadeDisplayName(id, name), png: await pngRes.blob(), bundleId }
}
