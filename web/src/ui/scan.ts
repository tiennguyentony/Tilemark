/**
 * Scan page (web-ui spec task 4, Requirement 3). Rear camera, the tile reader and the Scanner.
 *
 * - The pure state machine and the panel copy are in ./scanState.ts.
 * - The camera and frame code is the same as before (a copy of the part of web/src/ui/race.ts
 *   that does this, create-label Decision 22); the race page is not imported.
 * - The reader is the race page's TILE_READER_SOURCE, unchanged. Its model download is fetched
 *   once beforehand with ./progress.ts, so the loading bar shows real bytes; the reader's own
 *   fetch then comes from the HTTP cache.
 * - The Fragment in location.hash (a label made on the Create page) adds its product for this
 *   visit (sessionProducts). This page never rewrites its own URL.
 * - Product names are inserted with textContent only: a Fragment name comes from the URL.
 */

import { BUNDLE_ID, TILE_READER_SOURCE } from '../race/readerSource'
import type { ReadFrame, RgbaFrame } from '../race/tileReader'
import { parseContract } from '../reader/contract'
import type { TileReadout as ReaderReadout } from '../reader/types'
import { createScanner, type Scanner } from '../scanner/scanner'
import { sessionProducts } from '../sessionProducts'
import { cameraErrorCopy, cameraStoppedCopy, cameraUnavailableCopy, technicalLine } from './cameraErrors'
import { fetchWithProgress } from './progress'
import {
  INITIAL_SCAN_STATE,
  isReading,
  panelModel,
  scanReducer,
  SKIP_LOADING_MS,
  type Outline,
  type PanelAction,
  type ScanEvent,
  type ScanState,
} from './scanState'
import { createTileOverlay } from './tileOverlay'
import { mountWordmark } from './wordmark'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

const video = $<HTMLVideoElement>('video')
const panel = $('panel')
const els = {
  status: $('status'),
  readLine: $('read-line'),
  product: $('product'),
  readTime: $('read-time'),
  hint: $('hint'),
  detail: $('detail'),
  progress: $('progress'),
  technical: $('technical'),
  meta: $('meta'),
  action: $<HTMLButtonElement>('action'),
}

mountWordmark($('wordmark'), { home: '../', chip: true })
const overlay = createTileOverlay($<HTMLCanvasElement>('overlay'), video)

/** Read once per page visit. */
const session = sessionProducts(location.hash)

const frameCanvas = document.createElement('canvas')
const frameCtx = frameCanvas.getContext('2d', { willReadFrequently: true })!

let state: ScanState = INITIAL_SCAN_STATE
let read: ReadFrame | null = null
let scanner: Scanner = createScanner(session.configuration)
let action: PanelAction | null = null
let rendered = ''
let overlayKey = ''

const now = () => performance.now()

function dispatch(event: ScanEvent) {
  const next = scanReducer(state, event)
  if (next === state) return
  state = next
  render()
}

// ---------------------------------------------------------------------------
// Display
// ---------------------------------------------------------------------------

function debugLine(): string {
  const provider = TILE_READER_SOURCE.executionProvider ?? 'loading'
  return `bundle ${TILE_READER_SOURCE.bundleId} · reader ${provider}`
}

function setText(el: HTMLElement, text: string | null) {
  const value = text ?? ''
  if (el.textContent !== value) el.textContent = value
}

function render() {
  const model = panelModel(state, { now: now(), debug: debugLine() })
  const key = JSON.stringify(model)
  if (key !== rendered) {
    rendered = key
    panel.classList.toggle('is-sheet', model.sheet)
    if (model.alert) panel.setAttribute('role', 'alert')
    else panel.removeAttribute('role')
    panel.setAttribute('aria-label', model.sheet ? 'Result' : 'Scan status')

    setText(els.status, model.status?.text ?? null)
    els.status.className = model.status ? `tm-status tm-status--${model.status.tone}` : 'tm-status'
    setText(els.readLine, model.readLine)
    setText(els.product, model.product)
    setText(els.readTime, model.readTime)
    setText(els.hint, model.hint)
    setText(els.detail, model.detail)
    setText(els.technical, model.technical)
    setText(els.meta, model.meta)

    els.progress.hidden = model.progress === null
    if (model.progress !== null) {
      const pct = Math.round(model.progress * 100)
      els.progress.setAttribute('aria-valuenow', String(pct))
      ;(els.progress.firstElementChild as HTMLElement).style.width = `${pct}%`
    }

    action = model.button?.action ?? null
    els.action.hidden = model.button === null
    setText(els.action, model.button?.label ?? null)
  }
  renderOverlay()
  // Hold the loading state back for a cached model, then show it (design.md).
  if (state.view.kind === 'loadingReader') {
    const wait = state.view.since + SKIP_LOADING_MS - now()
    if (wait > 0) setTimeout(render, wait + 1)
  }
}

function renderOverlay() {
  const view = state.view
  if (view.kind === 'notSure') {
    const key = 'c' + JSON.stringify(view.outline.quad)
    if (key !== overlayKey) overlay.show({ style: 'candidate', ...view.outline })
    overlayKey = key
  } else if (view.kind === 'confirmed' && view.outline) {
    const key = 'k' + view.id
    if (key !== overlayKey) overlay.show({ style: 'confirmed', ...view.outline, id: view.id })
    overlayKey = key
  } else if (overlayKey !== '') {
    overlay.clear()
    overlayKey = ''
  }
}

els.action.addEventListener('click', () => {
  switch (action) {
    case 'turnOn':
      void startCamera()
      break
    case 'reload':
      location.reload()
      break
    case 'scanAnother':
      void scanAnother()
      break
  }
})

// ---------------------------------------------------------------------------
// Frames (copied from web/src/ui/race.ts, create-label Decision 22)
// ---------------------------------------------------------------------------

function nextVideoFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof video.requestVideoFrameCallback === 'function') video.requestVideoFrameCallback(() => resolve())
    else requestAnimationFrame(() => resolve())
  })
}

/** The current video frame at its delivered size. */
function captureFrame(): RgbaFrame | null {
  const w = video.videoWidth
  const h = video.videoHeight
  if (!w || !h) return null
  if (frameCanvas.width !== w) frameCanvas.width = w
  if (frameCanvas.height !== h) frameCanvas.height = h
  frameCtx.drawImage(video, 0, 0, w, h)
  const image = frameCtx.getImageData(0, 0, w, h)
  return { width: w, height: h, data: image.data }
}

/** The first whole tile the reader located, in the reader's frame pixels. */
function outlineOf(out: ReaderReadout): Outline | null {
  const d = out.detail
  const quad = d?.tileCorners[0]
  if (!d || !quad) return null
  return { quad, frame: { width: d.frameSize[0], height: d.frameSize[1] } }
}

/** Consecutive reader errors before the page gives up. */
const MAX_READ_ERRORS = 10

async function readLoop() {
  let errors = 0
  for (;;) {
    await nextVideoFrame()
    if (!isReading(state) || !read) continue
    const frame = captureFrame()
    if (!frame) continue
    const reader = read
    let out: ReaderReadout
    try {
      out = (await reader(frame)) as ReaderReadout
      errors = 0
    } catch (e) {
      if (++errors >= MAX_READ_ERRORS) dispatch({ type: 'readerFailed', technical: technicalLine(e) })
      continue
    }
    // Scan another may have replaced the reader while this frame was read.
    if (reader !== read || !isReading(state)) continue
    const shown = scanner.push(out.result)
    if (shown !== null) {
      dispatch({ type: 'confirmed', id: shown, name: session.nameOf(shown), at: now(), outline: outlineOf(out) })
    } else {
      dispatch({ type: 'frame', outline: outlineOf(out), hint: out.hint })
    }
  }
}

async function scanAnother() {
  scanner = createScanner(session.configuration)
  try {
    read = await TILE_READER_SOURCE.createReader() // a fresh frame window
  } catch (e) {
    dispatch({ type: 'readerFailed', technical: technicalLine(e) })
    return
  }
  dispatch({ type: 'scanAnother', at: now() })
}

// ---------------------------------------------------------------------------
// Reader
// ---------------------------------------------------------------------------

async function loadReader() {
  try {
    // The same folder readerSource.ts loads from: <site>/models/<bundle>/, this page being <site>/scan/.
    const base = new URL(`../models/${BUNDLE_ID}/`, location.href)
    const res = await fetch(new URL('contract.json', base))
    if (!res.ok) throw new Error(`GET ${res.url} failed with ${res.status}`)
    const contract = parseContract(await res.json())
    const total = contract.reader.bytes
    await fetchWithProgress(new URL(contract.reader.file, base).href, (p) =>
      dispatch({ type: 'readerProgress', load: { received: p.received, total: p.total ?? total } }),
    )
    read = await TILE_READER_SOURCE.createReader()
    dispatch({ type: 'readerReady', at: now() })
  } catch (e) {
    dispatch({ type: 'readerFailed', technical: technicalLine(e) })
  }
}

// ---------------------------------------------------------------------------
// Camera
// ---------------------------------------------------------------------------

async function startCamera() {
  dispatch({ type: 'turnOn' })
  if (!navigator.mediaDevices?.getUserMedia) {
    dispatch({ type: 'cameraFailed', error: cameraUnavailableCopy(globalThis.isSecureContext === true) })
    return
  }
  let stream: MediaStream
  try {
    // Same constraints as the race page.
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'environment', width: { ideal: 1080 }, height: { ideal: 1920 } },
    })
  } catch (e) {
    dispatch({ type: 'cameraFailed', error: cameraErrorCopy(e) })
    return
  }
  stream.getVideoTracks()[0]?.addEventListener('ended', () => dispatch({ type: 'streamEnded', error: cameraStoppedCopy() }))
  video.srcObject = stream
  // Not awaited: play() can stay pending until the first frame (or forever in a background tab).
  // The read loop skips frames until the video has a size.
  video.play().catch(() => {})
  dispatch({ type: 'cameraStarted', at: now() })
}

/** Start without the button when this site already has camera permission. */
async function autoStart() {
  try {
    const status = await navigator.permissions?.query({ name: 'camera' as PermissionName })
    if (status?.state === 'granted' && state.view.kind === 'cameraOff') void startCamera()
  } catch {
    // Firefox and older Safari do not know the camera permission name: keep the button.
  }
}

render()
void loadReader()
void autoStart()
void readLoop()
