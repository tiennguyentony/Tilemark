/**
 * Result_View DOM (create-label task 21.1, Requirements 17.1 to 17.6, 20.4, 20.6; design
 * "Download", "Full screen", "QR code"). Replaces task 20.3's placeholder.
 *
 * - The chosen Sample, or the uploaded picture (task 27.1), and the Marked_Label side by side
 *   (17.1). A Pre_Made_Label has no chosen artwork, so only the label is shown, tagged
 *   "pre-made" (20.4).
 * - Product_Name and `ID <n>` (17.1).
 * - Download: the label's Blob, unchanged, through an object URL, named
 *   `tilemark-<productId>-<bundleId>.png` (17.2, 17.3). For a Pre_Made_Label the Blob is the
 *   committed `label.png` and the Bundle_ID its `label.json` `bundle_id` (20.6).
 * - Full screen: `requestFullscreen()` on the label's container; the page CSS sets
 *   `object-fit: contain` and `image-rendering: pixelated` in full screen (17.4). The button is
 *   left out where the browser has no element full screen (iPhone Safari).
 * - The QR code of the Scanner_URL (17.5).
 *
 * The object URL is revoked when the view shows another label.
 */
import type { CreateScreenState } from './createScreenState'
import { downloadName, qrSvg } from './qr'

export type ResultState = Extract<CreateScreenState, { kind: 'result' }>

export interface ResultInput {
  readonly state: ResultState
  /**
   * URL of the artwork the label was made from: the Sample_Preview, or the object URL of the
   * uploaded picture (task 27.1, owned and revoked by main.ts); null for a Pre_Made_Label.
   */
  readonly artworkUrl: string | null
  /** scannerUrl(productId, productName) */
  scannerUrl(id: number, name: string): string
}

export interface ResultView {
  /** Shows a result; does nothing when `input.state` is the one already shown. */
  show(input: ResultInput): void
}

/** `ID 1001`, the way IDs are written (ui-design steering). */
function idText(id: number): string {
  return `ID ${id}`
}

export function createResultView(doc: Document, container: HTMLElement): ResultView {
  let shown: ResultState | null = null
  let objectUrl: string | null = null

  function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
    const e = doc.createElement(tag)
    if (className) e.className = className
    if (text !== undefined) e.textContent = text
    return e
  }

  function figure(src: string, alt: string, caption: string, captionClass: string): HTMLElement {
    const fig = el('figure', 'result-figure')
    const frame = el('div', 'result-frame')
    const img = el('img')
    img.src = src
    img.alt = alt
    img.decoding = 'async'
    frame.append(img)
    fig.append(frame, el('figcaption', captionClass, caption))
    return fig
  }

  return {
    show(input) {
      const { state } = input
      if (state === shown) return
      shown = state
      if (objectUrl !== null) URL.revokeObjectURL(objectUrl)
      objectUrl = URL.createObjectURL(state.png)
      const preMade = state.source === 'pre-made'

      const title = el('h2', undefined, 'Label ready')
      title.id = 'result-title'
      title.tabIndex = -1
      const line = el('p', 'result-line')
      line.append(el('span', undefined, state.productName + ' '), el('span', 'mono', `· ${idText(state.productId)}`))

      const pair = el('div', 'result-pair')
      if (!preMade && input.artworkUrl !== null) {
        pair.append(figure(input.artworkUrl, 'Original artwork', 'Original', 'result-caption'))
      }
      const marked = figure(
        objectUrl,
        `Marked label for ${state.productName}, ${idText(state.productId)}`,
        preMade ? `pre-made · ${idText(state.productId)}` : `Marked · ${idText(state.productId)}`,
        'result-caption strong',
      )
      pair.append(marked)
      pair.classList.toggle('single', pair.childElementCount === 1)
      const markedFrame = marked.querySelector<HTMLElement>('.result-frame')!

      const children: HTMLElement[] = [title, line, pair]
      if (!preMade) children.push(el('p', 'result-note', 'They look the same. Only the marked one reads'))

      let qr: HTMLElement | null = null
      try {
        qr = el('div', 'result-qr')
        const code = el('div', 'qr-box')
        // The SVG string is built by qrSvg from the module matrix; its only text is escaped.
        code.innerHTML = qrSvg(input.scannerUrl(state.productId, state.productName))
        qr.append(code, el('p', 'result-note', 'Scan this code with a phone to open the scanner'))
      } catch (e) {
        console.error(e)
        qr = null
      }
      if (qr) children.push(qr)

      children.push(el('div', 'spacer'))
      const actions = el('div', 'result-actions')
      const download = el('a', 'primary', 'Download')
      download.href = objectUrl
      download.download = downloadName(state.productId, state.bundleId)
      actions.append(download)
      if (typeof markedFrame.requestFullscreen === 'function') {
        const full = el('button', 'secondary', 'Full screen')
        full.type = 'button'
        full.addEventListener('click', () => {
          markedFrame.requestFullscreen().catch((e: unknown) => console.error(e))
        })
        actions.append(full)
      }
      children.push(actions)

      container.replaceChildren(...children)
      title.focus()
    },
  }
}
