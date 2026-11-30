/**
 * Create_Screen DOM (create-label task 20.3, design "Web state"). Maps a `ScreenView` to the
 * elements of `web/create/index.html`. Holds no rules of its own: what is offered, what is
 * enabled and what the status says come from the pure createScreenState.ts and healthGate.ts,
 * filled in by main.ts.
 *
 * - Sample choices: one radio `<input>` + `<label>` with its preview per offered Sample (5.4,
 *   5.5).
 * - Upload control (task 27.1, Delivery_Group 5): an `<input type="file">` in a `<label>` tile
 *   next to the Samples, tagged "experimental", shown only when the view offers it (health
 *   `uploads: true`, 15.2, 15.9). The file is handed to `onUpload`; main.ts checks it with
 *   upload.ts and the rejection message is shown under the Samples (15.5).
 * - Product_Name field with the accepted length shown while the name is not accepted (15.3, 15.4).
 * - Create disabled while invalid or while Create_Attempts run (15.4, 15.6, 15.8).
 * - Status: "Making your label (attempt k of 3)", "waking up" with "Skip the wait", too plain,
 *   the 4xx message, unreachable or no Server_URL (16.8, 16.9, 20.2, 20.3, 20.5, 20.8, 20.12).
 * - Pre_Made_Labels, each labelled "pre-made" next to its image (20.4).
 * - Result: the Result_View of resultView.ts (task 21.1: Sample and label side by side,
 *   download, full screen, QR code).
 */
import type { CreateScreenState, StatusMessage } from './createScreenState'
import { PRODUCT_NAME_ERROR } from './productName'
import { createResultView } from './resultView'

export interface ScreenView {
  readonly state: CreateScreenState
  /**
   * URL of the artwork the shown created label was made from (Sample_Preview or the upload's
   * object URL, 17.1); null for a Pre_Made_Label or no result.
   */
  readonly resultArtworkUrl: string | null
  /** From statusMessage(state, pending, hasServerUrl). */
  readonly status: StatusMessage | null
  /** offeredSampleIds(...) */
  readonly samples: readonly string[]
  readonly selectedSample: string | null
  /** uploadOffered(health uploads): show the upload control. */
  readonly uploadOffered: boolean
  /** Object URL of the accepted upload's preview; null when none was accepted. */
  readonly uploadPreviewUrl: string | null
  /** The accepted upload is the chosen artwork (no Sample is then selected). */
  readonly uploadSelected: boolean
  /** checkUpload's rejection message; empty when there is none. */
  readonly uploadError: string
  /** False while the trimmed Product_Name is not accepted. */
  readonly nameOk: boolean
  /** canCreate(state, gate) */
  readonly createEnabled: boolean
  /** Show the Pre_Made_Labels: the unreachable state, or the visitor chose "Skip the wait". */
  readonly showPreMade: boolean
  readonly preMadeError: string
  /** A Reader_Core load or run error, shown apart from the server state. */
  readonly readerError: string
  /** Debug line: bundle and execution provider. */
  readonly debug: string
}

export interface ScreenHandlers {
  onName(text: string): void
  onSample(id: string): void
  /** The visitor chose a file in the upload control. */
  onUpload(file: File): void
  onCreate(): void
  onSkip(): void
  onPreMade(id: number): void
}

export interface ScreenAssets {
  /** Sample_Preview URL of a Sample_ID. */
  samplePreviewUrl(id: string): string
  /** The Pre_Made_IDs and their `label.png` URLs. */
  readonly preMade: readonly { readonly id: number; readonly pngUrl: string }[]
  /** The Scanner_URL for the Result_View's QR code (qr.ts `scannerUrl`). */
  scannerUrl(id: number, name: string): string
}

export interface CreateScreen {
  render(view: ScreenView): void
}

/** `ID 1001`, the way IDs are written (ui-design steering). */
export function idText(id: number): string {
  return `ID ${id}`
}

/** "Sample 1" … "Sample 6", the accessible name of a Sample choice by its position. */
function sampleLabel(index: number): string {
  return `Sample ${index + 1}`
}

function byId<T extends HTMLElement>(doc: Document, id: string): T {
  const el = doc.getElementById(id)
  if (!el) throw new Error(`create page: missing #${id}`)
  return el as T
}

export function createScreen(doc: Document, handlers: ScreenHandlers, assets: ScreenAssets): CreateScreen {
  const form = byId<HTMLFormElement>(doc, 'form')
  const nameInput = byId<HTMLInputElement>(doc, 'name')
  const nameHint = byId(doc, 'name-hint')
  const samplesEl = byId(doc, 'samples')
  const samplesEmpty = byId(doc, 'samples-empty')
  const artworkGrid = byId(doc, 'artwork-grid')
  const upload = byId<HTMLLabelElement>(doc, 'upload')
  const uploadInput = byId<HTMLInputElement>(doc, 'upload-input')
  const uploadPreview = byId<HTMLImageElement>(doc, 'upload-preview')
  const uploadText = byId(doc, 'upload-text')
  const uploadError = byId(doc, 'upload-error')
  const premadeSection = byId(doc, 'premade')
  const premadeList = byId(doc, 'premade-list')
  const premadeError = byId(doc, 'premade-error')
  const statusTitle = byId(doc, 'status-title')
  const statusDetail = byId(doc, 'status-detail')
  const skip = byId<HTMLButtonElement>(doc, 'skip')
  const readerError = byId(doc, 'reader-error')
  const create = byId<HTMLButtonElement>(doc, 'create')
  const debug = byId(doc, 'debug')
  const result = byId(doc, 'result')

  nameInput.addEventListener('input', () => handlers.onName(nameInput.value))
  form.addEventListener('submit', (e) => {
    e.preventDefault()
    if (!create.disabled) handlers.onCreate()
  })
  skip.addEventListener('click', () => handlers.onSkip())
  uploadInput.addEventListener('change', () => {
    const file = uploadInput.files?.[0]
    // Cleared so that choosing the same file again fires `change` again.
    uploadInput.value = ''
    if (file !== undefined) handlers.onUpload(file)
  })

  // Pre_Made_Labels: static, built once.
  for (const { id, pngUrl } of assets.preMade) {
    const button = doc.createElement('button')
    button.type = 'button'
    button.className = 'premade'
    button.setAttribute('aria-label', `Pre-made label ${idText(id)}`)
    const img = doc.createElement('img')
    img.src = pngUrl
    img.alt = ''
    img.decoding = 'async'
    const caption = doc.createElement('span')
    caption.className = 'premade-caption'
    caption.textContent = idText(id)
    const tag = doc.createElement('span')
    tag.className = 'tag'
    tag.textContent = 'pre-made'
    button.append(img, caption, tag)
    button.addEventListener('click', () => handlers.onPreMade(id))
    premadeList.append(button)
  }

  let samplesKey = ''
  const resultView = createResultView(doc, result)

  function renderSamples(ids: readonly string[], selected: string | null) {
    const key = ids.join(',')
    if (key !== samplesKey) {
      samplesKey = key
      samplesEl.replaceChildren(
        ...ids.map((id, i) => {
          const label = doc.createElement('label')
          label.className = 'sample'
          const input = doc.createElement('input')
          input.type = 'radio'
          input.name = 'sample'
          input.value = id
          input.setAttribute('aria-label', sampleLabel(i))
          input.addEventListener('change', () => {
            if (input.checked) handlers.onSample(id)
          })
          const img = doc.createElement('img')
          img.src = assets.samplePreviewUrl(id)
          img.alt = ''
          img.decoding = 'async'
          label.append(input, img)
          return label
        }),
      )
    }
    for (const input of samplesEl.querySelectorAll<HTMLInputElement>('input[name="sample"]')) {
      input.checked = input.value === selected
    }
    samplesEmpty.hidden = ids.length > 0
  }


  return {
    render(view) {
      const showResult = view.state.kind === 'result'
      form.hidden = showResult
      result.hidden = !showResult
      if (view.state.kind === 'result') {
        resultView.show({
          state: view.state,
          artworkUrl: view.state.source === 'created' ? view.resultArtworkUrl : null,
          scannerUrl: assets.scannerUrl,
        })
        return
      }

      const working = view.state.kind === 'working'
      nameInput.disabled = working
      nameHint.textContent = PRODUCT_NAME_ERROR
      nameHint.classList.toggle('invalid', !view.nameOk)
      nameInput.setAttribute('aria-invalid', String(!view.nameOk))

      renderSamples(view.samples, view.uploadSelected ? null : view.selectedSample)
      for (const input of samplesEl.querySelectorAll<HTMLInputElement>('input')) input.disabled = working

      upload.hidden = !view.uploadOffered
      artworkGrid.classList.toggle('with-upload', view.uploadOffered)
      uploadInput.disabled = working || !view.uploadOffered
      upload.classList.toggle('selected', view.uploadOffered && view.uploadSelected)
      if (view.uploadPreviewUrl === null) {
        uploadPreview.hidden = true
        uploadPreview.removeAttribute('src')
      } else {
        if (uploadPreview.getAttribute('src') !== view.uploadPreviewUrl) uploadPreview.src = view.uploadPreviewUrl
        uploadPreview.hidden = false
      }
      uploadText.hidden = view.uploadPreviewUrl !== null
      uploadError.textContent = view.uploadOffered ? view.uploadError : ''

      premadeSection.hidden = !view.showPreMade
      premadeError.textContent = view.preMadeError

      const s = view.status
      statusTitle.textContent = s?.title ?? ''
      statusTitle.classList.toggle('error', s?.tone === 'error')
      statusTitle.setAttribute('role', s?.tone === 'error' ? 'alert' : 'status')
      statusDetail.textContent = s?.detail ?? ''
      skip.hidden = !(s?.skip ?? false) || view.showPreMade

      readerError.textContent = view.readerError
      create.disabled = !view.createEnabled
      debug.textContent = view.debug
    },
  }
}
