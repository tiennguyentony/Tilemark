/**
 * Create page entry (create-label task 20.3, design "Web state" and D12). Wires the DOM
 * (createScreen.ts), `crypto.getRandomValues` (cryptoU32), `fetch` and the timers (labelClient's
 * browserTimers) and the Reader_Core (master's loadTileReader with its default provider order).
 *
 * On open: `GET /health` (20.1) and, at the same time, the Reader_Core load. A Reader_Core load
 * error is shown apart from the server state. The rules live in the pure createFlow.ts,
 * healthGate.ts and createScreenState.ts; this file keeps the page's mutable state and renders.
 */
import { loadTileReader, type TileReaderSource } from '../../reader/browser'
import { modelUrl, siteRoot } from '../siteRoot'
import { BUNDLE_ID, MAX_CREATE_ATTEMPTS, serverUrl } from './config'
import { runCreate } from './createFlow'
import { createScreen } from './createScreen'
import {
  canCreate,
  chooseSample,
  offeredSampleIds,
  stateFromCreate,
  stateFromHealth,
  statusMessage,
  withHealthSlow,
  type CreateScreenState,
} from './createScreenState'
import { decodePng } from './decodePng'
import { createHealthGate, type PendingStatus } from './healthGate'
import { browserTimers, checkHealth, requestLabel, Unreachable, type ArtworkChoice } from './labelClient'
import { loadPreMade, preMadeUrls, PRE_MADE_IDS } from './premade'
import { cryptoU32 } from './productId'
import { scannerUrl } from './qr'
import { validateProductName } from './productName'
import { DEFAULT_SAMPLE_ID, samplePreviewUrl } from './samples'
import { checkUpload, uploadOffered } from './upload'

type ReaderState =
  | { kind: 'loading' }
  | { kind: 'ready'; source: TileReaderSource }
  | { kind: 'error'; message: string }

const root = siteRoot()
const server = serverUrl()
const gate = createHealthGate()

let state: CreateScreenState = server === null ? stateFromHealth('no-server-url') : { kind: 'idle', health: 'pending' }
/** The Health_Endpoint's sample list; null until it answers 200. */
let healthSamples: string[] | null = null
let selected: string | null = DEFAULT_SAMPLE_ID
/** The Health_Endpoint's `uploads`; null until it answers 200 (15.2, 15.9). */
let healthUploads: boolean | null = null
/** The accepted upload and the object URL of its preview (revoked in dropUpload). */
let upload: { file: File; url: string } | null = null
/** The accepted upload, not a Sample, is the chosen artwork. */
let uploadSelected = false
/** checkUpload's message for the last rejected file (15.5). */
let uploadError = ''
/** URL of the artwork the shown created label was made from (Result_View, 17.1); null otherwise. */
let resultArtworkUrl: string | null = null
let nameText = ''
/** The pending Label_Request has run for WAKING_UP_AFTER_MS. */
let labelSlow = false
/** The visitor chose "Skip the wait". */
let preMadeOpen = false
let preMadeError = ''
let runError = ''
let reader: ReaderState = { kind: 'loading' }
/** Bumped when a Pre_Made_Label is chosen, so a create run still going is ignored. */
let generation = 0

const screen = createScreen(
  document,
  {
    onName(text) {
      nameText = text
      render()
    },
    onSample(id) {
      selected = id
      uploadSelected = false
      uploadError = ''
      render()
    },
    onUpload(file) {
      chooseUpload(file)
    },
    onCreate() {
      void create()
    },
    onSkip() {
      preMadeOpen = true
      render()
    },
    onPreMade(id) {
      void choosePreMade(id)
    },
  },
  {
    samplePreviewUrl: (id) => samplePreviewUrl(id, root),
    preMade: PRE_MADE_IDS.map((id) => ({ id, pngUrl: preMadeUrls(id, root).png })),
    scannerUrl: (id, name) => scannerUrl(id, name, root),
  },
)

function pending(): PendingStatus | null {
  if (state.kind === 'idle' && (state.health === 'pending' || state.health === 'waking')) {
    return gate.status({ kind: 'health' }, state.health === 'waking')
  }
  if (state.kind === 'working') return gate.status({ kind: 'label', attempt: state.attempt, of: state.of }, labelSlow)
  return null
}

function debugLine(): string {
  const provider = reader.kind === 'ready' ? reader.source.executionProvider : reader.kind === 'loading' ? 'loading' : 'failed'
  return `bundle ${BUNDLE_ID} · reader ${provider}`
}

/** The chosen artwork: the accepted upload when it is selected and offered, else the Sample. */
function artworkChoice(): { artwork: ArtworkChoice; url: string } | null {
  if (uploadOffered(healthUploads) && uploadSelected && upload !== null) return { artwork: upload.file, url: upload.url }
  if (selected === null) return null
  return { artwork: selected, url: samplePreviewUrl(selected, root) }
}

/**
 * Upload chosen (15.5): a file over Max_Upload_Bytes or not PNG/JPEG shows the limit and sends
 * nothing; an accepted file becomes the chosen artwork, and the previous preview URL is revoked.
 */
function chooseUpload(file: File) {
  if (state.kind === 'working' || !uploadOffered(healthUploads)) return
  const check = checkUpload(file)
  if (!check.ok) {
    uploadError = check.message
    render()
    return
  }
  dropUpload()
  upload = { file, url: URL.createObjectURL(file) }
  uploadSelected = true
  uploadError = ''
  render()
}

/** Forgets the upload and revokes its object URL. */
function dropUpload() {
  if (upload !== null) URL.revokeObjectURL(upload.url)
  upload = null
  uploadSelected = false
}

function render() {
  const samples = offeredSampleIds(healthSamples)
  selected = chooseSample(selected, samples)
  const nameOk = validateProductName(nameText).ok
  const offered = uploadOffered(healthUploads)
  screen.render({
    state,
    resultArtworkUrl: state.kind === 'result' && state.source === 'created' ? resultArtworkUrl : null,
    status: statusMessage(state, pending(), server !== null),
    samples,
    selectedSample: selected,
    uploadOffered: offered,
    uploadPreviewUrl: offered ? (upload?.url ?? null) : null,
    uploadSelected: offered && uploadSelected && upload !== null,
    uploadError,
    nameOk,
    createEnabled: canCreate(state, {
      nameOk,
      sampleOk: artworkChoice() !== null,
      hasServerUrl: server !== null,
      readerOk: reader.kind !== 'error',
    }),
    showPreMade: state.kind === 'unreachable' || preMadeOpen,
    preMadeError,
    readerError: reader.kind === 'error' ? `The reader did not load: ${reader.message}` : runError,
    debug: debugLine(),
  })
}

// ---------------------------------------------------------------------------
// Reader_Core: starts loading when the page opens, next to the health check.
// ---------------------------------------------------------------------------
const readerLoad: Promise<TileReaderSource> = loadTileReader(modelUrl(BUNDLE_ID, root), { bundleId: BUNDLE_ID })
readerLoad.then(
  (source) => {
    reader = { kind: 'ready', source }
    render()
  },
  (e: unknown) => {
    reader = { kind: 'error', message: errorText(e) }
    render()
  },
)

// ---------------------------------------------------------------------------
// Health check (20.1 to 20.3, 20.5)
// ---------------------------------------------------------------------------
if (server !== null) {
  const onSlow = () => {
    state = withHealthSlow(state)
    render()
  }
  checkHealth(server, browserTimers(onSlow)).then(
    (res) => {
      if (res.ok) {
        gate.confirm()
        healthSamples = res.samples
        healthUploads = res.uploads
      }
      // A create run decides its own outcome; the health answer only settles the idle state.
      if (state.kind === 'idle') state = stateFromHealth(res)
      render()
    },
    (e: unknown) => {
      if (!(e instanceof Unreachable)) console.error(e)
      if (state.kind === 'idle') state = stateFromHealth(e instanceof Unreachable ? e : new Unreachable('network', errorText(e)))
      render()
    },
  )
}

// ---------------------------------------------------------------------------
// Create (15.6, 15.8, 16.6 to 16.9, 20.12, 20.13)
// ---------------------------------------------------------------------------
async function create() {
  const name = validateProductName(nameText)
  const choice = artworkChoice()
  if (!name.ok || choice === null || state.kind === 'working') return
  const run = ++generation
  const before = state
  runError = ''
  labelSlow = false
  state = { kind: 'working', attempt: 1, of: MAX_CREATE_ATTEMPTS }
  render()
  try {
    const source = await readerLoad
    const outcome = await runCreate(
      choice.artwork,
      {
        nextU32: cryptoU32,
        async requestLabel(bits, artwork) {
          const timers = browserTimers(() => {
            if (run !== generation) return
            labelSlow = true
            render()
          })
          try {
            return await requestLabel(server ?? '', bits, artwork, timers)
          } finally {
            if (run === generation) {
              labelSlow = false
              render()
            }
          }
        },
        decodePng,
        reader: source,
        onAttempt(k, of) {
          if (run !== generation) return
          labelSlow = false
          state = { kind: 'working', attempt: k, of }
          render()
        },
      },
      { serverUrl: server },
    )
    if (run !== generation) return
    state = stateFromCreate(outcome, name.name)
    if (state.kind === 'result') {
      resultArtworkUrl = choice.url
      // The result page has no way back to the form: an upload that is not shown is let go.
      if (typeof choice.artwork === 'string') dropUpload()
    }
  } catch (e) {
    if (run !== generation) return
    // Not about the Label_Server (a Reader_Core load or run failure): shown apart, Create stays usable.
    console.error(e)
    runError = `The reader failed: ${errorText(e)}`
    state = before
  }
  render()
}

// ---------------------------------------------------------------------------
// Pre_Made_Labels (20.4, 20.6, 20.7)
// ---------------------------------------------------------------------------
let preMadeToken = 0

async function choosePreMade(id: number) {
  const token = ++preMadeToken
  preMadeError = ''
  render()
  try {
    const label = await loadPreMade(id, root)
    if (token !== preMadeToken) return
    generation++ // a create run still going is ignored from here on
    state = { kind: 'result', source: 'pre-made', ...label }
    resultArtworkUrl = null
    dropUpload() // a Pre_Made_Label shows no artwork

  } catch (e) {
    if (token !== preMadeToken) return
    preMadeError = `The pre-made label did not load: ${errorText(e)}`
  }
  render()
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

render()
