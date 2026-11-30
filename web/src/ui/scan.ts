// Scan_Page: rear camera, master's tile reader and Scanner, the Fragment's product for this visit.
// Spec: .kiro/specs/create-label (task 18.9, Requirements 17.7, 17.8, 19, 21.1, 24.12; Decision 22).
// The race page is not imported: the camera and frame code below is a copy of the part of
// web/src/ui/race.ts that does the same (Decision 22), so the race page stays unchanged.
// This page never rewrites its own URL: the Fragment in location.hash stays (Decision 5).

import { TILE_READER_SOURCE } from '../race/readerSource'
import type { ReadFrame, RgbaFrame, TileReadout } from '../race/tileReader'
import { createScanner } from '../scanner/scanner'
import { sessionProducts } from '../sessionProducts'
import { scanStatusLines, type ReaderState, type ScanLine } from './scanStatus'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

const video = $<HTMLVideoElement>('video')
const statusEl = $('status')
const hintEl = $('hint')
const errorEl = $('error')
const debugEl = $('debug')

/** Read once per page visit (Requirement 19.1). */
const session = sessionProducts(location.hash)

const frameCanvas = document.createElement('canvas')
const frameCtx = frameCanvas.getContext('2d', { willReadFrequently: true })!

let readerState: ReaderState = { kind: 'loading' }
/** The latest Shown_Product; it stays until the Scanner shows another one. */
let shownId: number | null = null
let latest: TileReadout | null = null
let cameraError = ''
let rendered = ''

// ---------------------------------------------------------------------------
// Display
// ---------------------------------------------------------------------------

function lineElement(line: ScanLine): HTMLElement {
  const el = document.createElement('div')
  el.className = `line-${line.kind}`
  el.textContent = line.text
  return el
}

function render() {
  const lines = scanStatusLines({
    shownId,
    hint: latest?.hint ?? null,
    missingTags: latest?.missingTags,
    nameOf: session.nameOf,
    readerState,
  })
  const key = JSON.stringify([lines, cameraError])
  if (key === rendered) return // unchanged: keep the elements, so the read fades in once
  rendered = key
  statusEl.replaceChildren(
    ...lines.filter((l) => l.kind === 'product' || l.kind === 'id' || l.kind === 'status').map(lineElement),
  )
  hintEl.textContent = lines.find((l) => l.kind === 'hint')?.text ?? ''
  errorEl.textContent = [cameraError, ...lines.filter((l) => l.kind === 'error').map((l) => l.text)]
    .filter((t) => t !== '')
    .join('\n')
  renderDebug()
}

function renderDebug() {
  const provider = TILE_READER_SOURCE.executionProvider ?? 'loading'
  debugEl.textContent = `bundle ${TILE_READER_SOURCE.bundleId} · reader on ${provider}`
}

// ---------------------------------------------------------------------------
// Frames (copied from web/src/ui/race.ts, Decision 22)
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

// ---------------------------------------------------------------------------
// The one read loop
// ---------------------------------------------------------------------------

async function scanLoop() {
  let read: ReadFrame
  try {
    read = await TILE_READER_SOURCE.createReader()
  } catch (e) {
    readerState = { kind: 'error', message: (e as Error).message }
    render()
    return
  }
  readerState = { kind: 'ready' }
  // The Fragment's Product_ID is in the catalog; the 2-in-a-row rule is unchanged (19.5).
  const scanner = createScanner(session.configuration)
  render()
  for (;;) {
    await nextVideoFrame()
    const frame = captureFrame()
    if (!frame) continue
    let out: TileReadout
    try {
      out = await read(frame)
    } catch (e) {
      readerState = { kind: 'error', message: (e as Error).message }
      render()
      continue
    }
    if (readerState.kind === 'error') readerState = { kind: 'ready' }
    latest = out
    const shown = scanner.push(out.result)
    if (shown !== null) shownId = shown
    render()
  }
}

// ---------------------------------------------------------------------------
// Start-up
// ---------------------------------------------------------------------------

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    cameraError = 'The camera is not available here. Open the page over HTTPS'
    render()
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
    cameraError = `The camera did not start (${(e as Error).name}). Allow camera access and reload the page`
    render()
    return
  }
  stream.getVideoTracks()[0]?.addEventListener('ended', () => {
    cameraError = 'The camera stopped. Reload the page'
    render()
  })
  video.srcObject = stream
  await video.play().catch(() => {})
}

// Load the model while the camera starts.
TILE_READER_SOURCE.preload().catch((e) => {
  readerState = { kind: 'error', message: (e as Error).message }
  render()
})
render()
void startCamera()
void scanLoop()
