/**
 * Make a label page (web-ui spec task 5, Requirement 4).
 *
 * - State and copy rules: ./makeState.ts. Service client: ./labelService.ts.
 * - With VITE_LABEL_SERVER_URL empty (the same env var as /create/), `npm run dev` uses ./labelServiceMock.ts (loaded only
 *   behind import.meta.env.DEV, so it is not in a production build) and the page says
 *   "Mock label service". A production build without the URL shows "Label service not configured".
 * - Names and service URLs reach the DOM through textContent and element properties only.
 */
import { qrSvg, scannerUrl } from './create/qr'
import { cropMarksHtml } from './cropMarks'
import {
  chooseService,
  createLabelService,
  LABEL_ERROR_COPY,
  LabelServiceError,
  type MakeLabel,
} from './labelService'
import {
  downloadName,
  initialMakeState,
  makeReducer,
  shouldSend,
  type MakeError,
  type MakeEvent,
  type MakeState,
} from './makeState'
import { mountWordmark } from './wordmark'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

mountWordmark($('wordmark'), { home: '../' })

const layout = $('layout')
const form = $<HTMLFormElement>('form')
const nameInput = $<HTMLInputElement>('name')
const nameError = $('name-error')
const presetButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-preset]')]
const uploadTile = $('upload')
const uploadInput = $<HTMLInputElement>('upload-input')
const artworkError = $('artwork-error')
const formError = $('form-error')
const submit = $<HTMLButtonElement>('submit')
const markingName = $('marking-name')
const progress = $('progress')
const progressText = $('progress-text')
const previewFrame = $('preview-frame')
const previewCaption = $('preview-caption')
const resultName = $('result-name')
const resultId = $('result-id')
const originalFrame = $('original-frame')
const markedFrame = $('marked-frame')
const markedCaption = $('marked-caption')
const downloadButton = $<HTMLButtonElement>('download')
const printButton = $<HTMLButtonElement>('print')
const downloadError = $('download-error')
const downloadTechnical = $('download-technical')
const printImg = $<HTMLImageElement>('print-img')
const scanHere = $<HTMLAnchorElement>('scan-here')
const scanQr = $('scan-qr')
const qrBox = $('qr-box')

/** Measured on the deployed Label_Server, warm: 3.2 s and 4.1 s (RUN-LOG, server check). */
const USUAL_TIME = 'Usually 3 to 4 s'

/** Preset artworks in public/artwork/, 114 : 149, relative to this page (<site>/make/). */
const PRESET_URLS = [1, 2, 3].map((n) => new URL(`../artwork/artwork-${n}.png`, location.href).href)

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

const choice = chooseService(import.meta.env.VITE_LABEL_SERVER_URL, import.meta.env.DEV)
let makeLabel: MakeLabel | null = choice.kind === 'real' ? createLabelService(choice.base) : null
const notConfigured: MakeError | null =
  choice.kind === 'notConfigured' ? { message: LABEL_ERROR_COPY.notConfigured, technical: choice.technical } : null

if (import.meta.env.DEV && choice.kind === 'mock') {
  const { createMockLabelService } = await import('./labelServiceMock')
  makeLabel = createMockLabelService()
  const note = document.createElement('p')
  note.className = 'tm-meta mock-note'
  note.textContent = 'Mock label service'
  document.querySelector('.top')!.append(note)
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let state: MakeState = initialMakeState(notConfigured)
let upload: File | null = null
let uploadUrl: string | null = null
/** Object URL of the last marked label PNG. */
let markedObjectUrl: string | null = null

function dispatch(event: MakeEvent): MakeState {
  const before = state
  state = makeReducer(state, event)
  if (state !== before) render(before)
  return before
}

function artworkUrl(): string {
  return state.artwork.kind === 'upload' && uploadUrl ? uploadUrl : PRESET_URLS[state.artwork.kind === 'preset' ? state.artwork.index : 0]
}

async function artworkBlob(): Promise<Blob> {
  if (state.artwork.kind === 'upload' && upload) return upload
  const url = PRESET_URLS[state.artwork.kind === 'preset' ? state.artwork.index : 0]
  const res = await fetch(url)
  if (!res.ok) throw new Error(`GET ${url} failed with ${res.status}`)
  return res.blob()
}

// ---------------------------------------------------------------------------
// Display
// ---------------------------------------------------------------------------

/** A crop-marked frame holding one image, the URL set as a property (never parsed as HTML). */
function framedImage(container: HTMLElement, url: string, label: string, muted = false) {
  container.innerHTML = cropMarksHtml('', { label, muted })
  const img = document.createElement('img')
  img.alt = ''
  img.src = url
  container.querySelector('.tm-crop__body')!.append(img)
}

function setText(el: HTMLElement, text: string) {
  if (el.textContent !== text) el.textContent = text
}

let shownPreview = ''

function render(before: MakeState) {
  const phase = state.phase === 'submitting' ? 'marking' : state.phase
  layout.dataset.phase = phase

  // Form
  if (nameInput.value !== state.name) nameInput.value = state.name
  setText(nameError, state.nameError ?? '')
  nameInput.setAttribute('aria-invalid', state.nameError ? 'true' : 'false')
  presetButtons.forEach((b, i) => {
    const on = state.artwork.kind === 'preset' && state.artwork.index === i
    b.setAttribute('aria-pressed', String(on))
  })
  uploadTile.setAttribute('aria-pressed', String(state.artwork.kind === 'upload'))
  setText(artworkError, state.artworkError ?? '')
  formError.replaceChildren()
  if (state.error) {
    const line = document.createElement('p')
    line.className = 'tm-error'
    line.textContent = state.error.message
    const tech = document.createElement('p')
    tech.className = 'tm-meta'
    tech.textContent = state.error.technical
    formError.append(line, tech)
  }

  // Preview (desktop form, marking)
  const url = artworkUrl()
  if (url !== shownPreview) {
    framedImage(previewFrame, url, phase === 'marking' ? 'Your artwork, being marked' : 'Preview of the selected artwork')
    shownPreview = url
  }
  setText(previewCaption, phase === 'marking' ? 'Marking' : 'Preview · 114 × 149 mm')

  // Marking
  setText(markingName, state.name.trim())
  progress.hidden = state.progress === null
  if (state.progress !== null) {
    const pct = Math.round(state.progress * 100)
    progress.setAttribute('aria-valuenow', String(pct))
    ;(progress.firstElementChild as HTMLElement).style.width = `${pct}%`
    setText(progressText, `${pct} %`)
  } else {
    // The Label_Server reports no progress: status line only, no bar (A-Handoff "Progress bar").
    setText(progressText, state.phase === 'marking' || state.phase === 'submitting' ? USUAL_TIME : '')
  }

  // Result
  if (state.result && before.result !== state.result) {
    const r = state.result
    setText(resultName, r.name)
    setText(resultId, `· ID ${r.id}`)
    framedImage(originalFrame, r.originalUrl, 'Original artwork', true)
    framedImage(markedFrame, r.markedUrl, 'Marked label, with the ID hidden in the artwork')
    setText(markedCaption, `Marked · ID ${r.id}`)
    printImg.src = r.markedUrl
    showScanLink(r.id, r.name)
    setText(downloadError, '')
    setText(downloadTechnical, '')
    const heading = document.querySelector<HTMLElement>('.result-head h1')
    heading?.setAttribute('tabindex', '-1')
    heading?.focus()
  }

  if (before.phase !== 'form' && state.phase === 'form') submit.focus()
}

/**
 * The Scan page confirms only IDs it knows: 1001 to 1003, or the ID in its `#id=…&name=…` link.
 * A new label's ID reaches the phone only through this link (web-ui task 15), as on /create/.
 */
function showScanLink(id: number, name: string) {
  let url: string
  try {
    url = scannerUrl(id, name)
  } catch {
    scanHere.hidden = true
    scanQr.hidden = true
    return
  }
  scanHere.href = url
  scanHere.hidden = false
  scanQr.hidden = false
  // The SVG string is built by qrSvg from the module matrix; its only text is escaped.
  qrBox.innerHTML = qrSvg(url)
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

nameInput.addEventListener('input', () => dispatch({ type: 'setName', name: nameInput.value }))

presetButtons.forEach((b, i) => b.addEventListener('click', () => dispatch({ type: 'choosePreset', index: i })))

uploadInput.addEventListener('change', () => {
  const file = uploadInput.files?.[0]
  uploadInput.value = ''
  if (!file) return
  const next = makeReducer(state, { type: 'chooseUpload', fileName: file.name, fileType: file.type, size: file.size })
  if (next.artwork.kind === 'upload') {
    if (uploadUrl) URL.revokeObjectURL(uploadUrl)
    upload = file
    uploadUrl = URL.createObjectURL(file)
    uploadTile.querySelector('img')?.remove()
    const thumb = document.createElement('img')
    thumb.alt = ''
    thumb.src = uploadUrl
    uploadTile.prepend(thumb)
    uploadTile.classList.add('has-file')
  }
  dispatch({ type: 'chooseUpload', fileName: file.name, fileType: file.type, size: file.size })
})

form.addEventListener('submit', (e) => {
  e.preventDefault()
  const before = dispatch({ type: 'submit' })
  if (state.nameError) nameInput.focus()
  if (shouldSend(before, state)) void send()
})

async function send() {
  if (!makeLabel) {
    dispatch({ type: 'failed', error: notConfigured ?? { message: LABEL_ERROR_COPY.notConfigured, technical: 'no label service' } })
    return
  }
  try {
    // Presets are this site's own PNGs, so both presets and uploads go as an `artwork` file part.
    const original = artworkUrl()
    const blob = await artworkBlob()
    const made = await makeLabel({ name: state.name, artwork: { kind: 'upload', blob } }, (fraction) =>
      dispatch({ type: 'progress', fraction }),
    )
    if (markedObjectUrl) URL.revokeObjectURL(markedObjectUrl)
    markedObjectUrl = URL.createObjectURL(made.png)
    dispatch({ type: 'done', result: { id: made.id, name: made.name, markedUrl: markedObjectUrl, originalUrl: original } })
  } catch (e) {
    const error: MakeError =
      e instanceof LabelServiceError
        ? { message: e.message, technical: e.technical }
        : { message: LABEL_ERROR_COPY.serverError, technical: e instanceof Error ? `${e.name}: ${e.message}` : String(e) }
    dispatch({ type: 'failed', error })
  }
}

downloadButton.addEventListener('click', async () => {
  const r = state.result
  if (!r) return
  setText(downloadError, '')
  setText(downloadTechnical, '')
  try {
    const res = await fetch(r.markedUrl)
    if (!res.ok) throw new Error(`GET ${r.markedUrl} failed with ${res.status}`)
    const href = URL.createObjectURL(await res.blob())
    const a = document.createElement('a')
    a.href = href
    a.download = downloadName(r.id)
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(href), 10_000)
  } catch (e) {
    setText(downloadError, 'The download did not start. Try again')
    setText(downloadTechnical, e instanceof Error ? `${e.name}: ${e.message}` : String(e))
  }
})

printButton.addEventListener('click', () => {
  if (!state.result) return
  const go = () => window.print()
  if (printImg.complete && printImg.naturalWidth > 0) go()
  else printImg.addEventListener('load', go, { once: true })
})

render(state)
