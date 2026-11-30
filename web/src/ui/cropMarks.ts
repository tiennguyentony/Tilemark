/**
 * Crop marks around a label preview (web-ui spec task 2.2, Requirements 2.1, 4.3, 4.4).
 *
 * Four pairs of 1 px hairlines, 12 px long, each starting 4 px outside its corner of the
 * preview (A-Handoff "Wordmark and crop marks"). The frame pads the preview by 16 px on every
 * side; base.css (.tm-crop) places the marks. Crop marks appear only here and in the wordmark.
 *
 * `cropMarksHtml` is a pure string builder; `wrapInCropMarks` moves an existing element into a
 * new frame in the DOM.
 */

export type Corner = 'tl' | 'tr' | 'bl' | 'br'
export const CORNERS: readonly Corner[] = Object.freeze(['tl', 'tr', 'bl', 'br'])

export interface CropMarkOptions {
  /** Accessible name; the frame gets role="img" when set. */
  readonly label?: string
  /** Marks in --tm-text-3 instead of --tm-text-2 (the "Original" preview on the desktop result). */
  readonly muted?: boolean
  /** Extra class names for the frame, for page layout (size of the preview). */
  readonly className?: string
}

/** The eight mark elements. */
export function marksHtml(): string {
  return CORNERS.map(
    (c) => `<span class="tm-crop__mark tm-crop__mark--${c} tm-crop__mark--h"></span><span class="tm-crop__mark tm-crop__mark--${c} tm-crop__mark--v"></span>`,
  ).join('')
}

function frameAttrs(options: CropMarkOptions): string {
  const cls = ['tm-crop', options.muted ? 'tm-crop--muted' : '', options.className ?? ''].filter(Boolean).join(' ')
  const label = options.label === undefined ? '' : ` role="img" aria-label="${escapeAttr(options.label)}"`
  return `class="${cls}"${label}`
}

/** A crop-marked frame around `bodyHtml` (trusted markup, for example an <img>). */
export function cropMarksHtml(bodyHtml: string, options: CropMarkOptions = {}): string {
  return `<div ${frameAttrs(options)}>${marksHtml()}<div class="tm-crop__body">${bodyHtml}</div></div>`
}

/** Put `body` inside a new crop-marked frame, in the place `body` had in the document. */
export function wrapInCropMarks(body: HTMLElement, options: CropMarkOptions = {}): HTMLElement {
  const doc = body.ownerDocument
  const holder = doc.createElement('div')
  holder.innerHTML = cropMarksHtml('', options)
  const frame = holder.firstElementChild as HTMLElement
  const slot = frame.querySelector('.tm-crop__body') as HTMLElement
  body.replaceWith(frame)
  slot.append(body)
  return frame
}

function escapeAttr(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}
