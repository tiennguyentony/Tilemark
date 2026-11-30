/**
 * Wordmark (web-ui spec task 2.1, Requirement 1.7): the crop-mark glyph plus "Tilemark",
 * as a link to Home. Optional page name on the right in --tm-text-3.
 *
 * The markup builders are pure strings, so they run in Vitest under Node; `mountWordmark`
 * is the only function that touches the DOM. Styles are in base.css (.tm-wordmark,
 * .tm-wordmark-row, .tm-chip, .tm-page-name).
 */

/** The glyph: four pairs of crop marks, 16 px box, 1 px stroke (A-Handoff "Wordmark and crop marks"). */
export const GLYPH_PATH = 'M0 5.5H3M5.5 0V3M10.5 0V3M13 5.5H16M0 10.5H3M5.5 13V16M10.5 13V16M13 10.5H16'

/** The glyph as inline SVG in `currentColor`, hidden from assistive tech. */
export function glyphSvg(): string {
  return (
    '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" ' +
    `aria-hidden="true" focusable="false"><path d="${GLYPH_PATH}"/></svg>`
  )
}

export interface WordmarkOptions {
  /** The Home URL relative to the page: './' on Home, '../' one level down. */
  readonly home: string
  /** Draw it as the chip that sits on the camera view (Scan). */
  readonly chip?: boolean
}

/** The wordmark link. */
export function wordmarkHtml({ home, chip = false }: WordmarkOptions): string {
  const cls = chip ? 'tm-wordmark tm-chip' : 'tm-wordmark'
  return `<a class="${cls}" href="${escapeAttr(home)}" aria-label="Tilemark home">${glyphSvg()}<span>Tilemark</span></a>`
}

/** The header row: wordmark on the left, optional page name on the right. */
export function wordmarkRowHtml(options: WordmarkOptions & { readonly pageName?: string }): string {
  const name = options.pageName ? `<span class="tm-page-name">${escapeText(options.pageName)}</span>` : ''
  return `<header class="tm-wordmark-row">${wordmarkHtml(options)}${name}</header>`
}

/** Replace `target`'s content with the wordmark row (or the chip alone when `chip` is set). */
export function mountWordmark(target: HTMLElement, options: WordmarkOptions & { readonly pageName?: string }): void {
  target.innerHTML = options.chip ? wordmarkHtml(options) : wordmarkRowHtml(options)
}

function escapeText(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function escapeAttr(text: string): string {
  return escapeText(text).replace(/"/g, '&quot;')
}
