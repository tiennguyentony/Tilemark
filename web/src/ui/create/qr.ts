/**
 * Result_View helpers (create-label task 21.1, Requirements 17.2, 17.3, 17.5, 17.7; design
 * "Download" and "QR code", R12). Pure: no DOM, so they are tested in Node.
 *
 * The QR module matrix comes from master's `qrMatrix` in `web/src/print/qrSheet.ts` (`qrcode`
 * 1.5.4, MIT; only `QRCode.create` is used, which in the browser bundle resolves to the
 * package's `lib/browser.js` through its `browser` field). The print sheet's own `qrSvg` sizes
 * the code in millimetres; this one is sized by CSS on screen.
 */
import { formatFragment } from '../../fragment'
import { QUIET_ZONE_MODULES, qrMatrix } from '../../print/qrSheet'
import { siteRoot } from '../siteRoot'
import { SCANNER_PATH } from './config'

/**
 * The Scanner_URL the QR code carries: `<site root>scan/#id=…&name=…` (Requirement 17.5,
 * Decisions 5 and 22). `root` defaults to the page's site root (tilemark-site-root meta tag).
 * Throws RangeError when `formatFragment` rejects the id or name.
 */
export function scannerUrl(id: number, name: string, root: URL = siteRoot()): string {
  return new URL(SCANNER_PATH, root).href + formatFragment(id, name)
}

/** The download file name: `tilemark-<productId>-<bundleId>.png` (Requirement 17.3). */
export function downloadName(productId: number, bundleId: string): string {
  return `tilemark-${productId}-${bundleId}.png`
}

function escapeXml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}

/**
 * One QR code for `text` as an SVG string: viewBox in modules with the Quiet_Zone, no fixed
 * size and no fill colours (the page's CSS sets both from tokens: `.qr-bg` and `.qr-dark`).
 * `data-text` holds the payload.
 */
export function qrSvg(text: string): string {
  const matrix = qrMatrix(text)
  const total = matrix.size + 2 * QUIET_ZONE_MODULES
  const runs: string[] = []
  matrix.dark.forEach((row, r) => {
    let c = 0
    while (c < row.length) {
      if (!row[c]) {
        c++
        continue
      }
      const from = c
      while (c < row.length && row[c]) c++
      runs.push(`M${from + QUIET_ZONE_MODULES} ${r + QUIET_ZONE_MODULES}h${c - from}v1h-${c - from}z`)
    }
  })
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="qr" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"` +
    ` role="img" aria-label="QR code that opens the scanner for this label" data-text="${escapeXml(text)}">` +
    `<rect class="qr-bg" width="${total}" height="${total}"/>` +
    `<path class="qr-dark" d="${runs.join('')}"/>` +
    `</svg>`
  )
}
