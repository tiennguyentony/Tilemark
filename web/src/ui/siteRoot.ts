/**
 * Site-root URLs for pages that are not one fixed level below the root (create-label task 6.1,
 * Decision 21, Requirement 24.12). One build serves GitHub Pages under /ShadowCode/ and Vercel
 * at /, so no URL here is root-absolute: the page states where the site root is, relative to
 * itself, in <meta name="tilemark-site-root" content="../">, and every URL is resolved from it.
 */

const META_NAME = 'tilemark-site-root'

/** The site root: the meta tag's content resolved against the page's base URI. */
export function siteRootFrom(metaContent: string, baseUri: string): URL {
  return new URL(metaContent, baseUri)
}

/** The site root of the current page, from its tilemark-site-root meta tag and document.baseURI. */
export function siteRoot(): URL {
  const meta = document.querySelector<HTMLMetaElement>(`meta[name="${META_NAME}"]`)
  if (!meta) throw new Error(`Missing <meta name="${META_NAME}"> on this page`)
  return siteRootFrom(meta.content, document.baseURI)
}

/** The bundle folder <root>/models/<bundleId>/, with a trailing slash. */
export function modelUrl(bundleId: string, root: URL = siteRoot()): string {
  return new URL('models/' + bundleId + '/', root).href
}

/** A pre-made label file, <root>/premade/<id>/<file>. */
export function premadeUrl(id: number | string, file: string, root: URL = siteRoot()): string {
  return new URL('premade/' + id + '/' + file, root).href
}
