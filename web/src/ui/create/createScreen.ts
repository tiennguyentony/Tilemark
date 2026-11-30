/**
 * Create_Screen DOM (create-label task 20.3, design "Web state"). Maps a `ScreenView` to the
 * elements of `web/create/index.html`. Holds no rules of its own: what is offered, what is
 * enabled and what the status says come from the pure createScreenState.ts and healthGate.ts,
 * filled in by main.ts.
 *
 * - Sample choices: one radio `<input>` + `<label>` with its preview per offered Sample (5.4,
 *   5.5); no upload control (15.2, Upload_Support not delivered).
 * - Product_Name field with the accepted length shown while the name is not accepted (15.3, 15.4).
 * - Create disabled while invalid or while Create_Attempts run (15.4, 15.6, 15.8).
 * - Status: "Making your label (attempt k of 3)", "waking up" with "Skip the wait", too plain,
 *   the 4xx message, unreachable or no Server_URL (16.8, 16.9, 20.2, 20.3, 20.5, 20.8, 20.12).
 * - Pre_Made_Labels, each labelled "pre-made" next to its image (20.4).
 * - Result: a minimal placeholder (`renderResultPlaceholder`); task 21.1's resultView.ts
 *   replaces it with the full Result_View (QR code, download, full screen).
 */
import type { CreateScreenState, StatusMessage } from './createScreenState'
import { PRODUCT_NAME_ERROR } from './productName'

export interface ScreenView {
  readonly state: CreateScreenState
  /** From statusMessage(state, pending, hasServerUrl). */
  readonly status: StatusMessage | null
  /** offeredSampleIds(...) */
  readonly samples: readonly string[]
  readonly selectedSample: string | null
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
  onCreate(): void
  onSkip(): void
  onPreMade(id: number): void
}

export interface ScreenAssets {
  /** Sample_Preview URL of a Sample_ID. */
  samplePreviewUrl(id: string): string
  /** The Pre_Made_IDs and their `label.png` URLs. */
  readonly preMade: readonly { readonly id: number; readonly pngUrl: string }[]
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
  let resultKey: unknown = null
  let resultUrl: string | null = null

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

  function renderResult(state: Extract<CreateScreenState, { kind: 'result' }>) {
    if (resultKey === state) return
    resultKey = state
    if (resultUrl !== null) URL.revokeObjectURL(resultUrl)
    resultUrl = URL.createObjectURL(state.png)
    renderResultPlaceholder(doc, result, state, resultUrl)
    byId(doc, 'result-title').focus()
  }

  return {
    render(view) {
      const showResult = view.state.kind === 'result'
      form.hidden = showResult
      result.hidden = !showResult
      if (view.state.kind === 'result') {
        renderResult(view.state)
        return
      }

      const working = view.state.kind === 'working'
      nameInput.disabled = working
      nameHint.textContent = PRODUCT_NAME_ERROR
      nameHint.classList.toggle('invalid', !view.nameOk)
      nameInput.setAttribute('aria-invalid', String(!view.nameOk))

      renderSamples(view.samples, view.selectedSample)
      for (const input of samplesEl.querySelectorAll<HTMLInputElement>('input')) input.disabled = working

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

/**
 * Minimal Result_View stand-in until task 21.1: heading, the Product_Name and `ID <n>`, the
 * "pre-made" tag for a Pre_Made_Label, and the label image (the screen's bright element).
 */
export function renderResultPlaceholder(
  doc: Document,
  container: HTMLElement,
  state: Extract<CreateScreenState, { kind: 'result' }>,
  pngUrl: string,
): void {
  const title = doc.createElement('h2')
  title.id = 'result-title'
  title.tabIndex = -1
  title.textContent = 'Label ready'
  const line = doc.createElement('p')
  line.className = 'result-line'
  const name = doc.createElement('span')
  name.textContent = state.productName + ' '
  const id = doc.createElement('span')
  id.className = 'mono'
  id.textContent = `· ${idText(state.productId)}`
  line.append(name, id)
  const figure = doc.createElement('figure')
  figure.className = 'result-figure'
  const img = doc.createElement('img')
  img.src = pngUrl
  img.alt = `Label for ${state.productName}, ${idText(state.productId)}`
  figure.append(img)
  if (state.source === 'pre-made') {
    const tag = doc.createElement('figcaption')
    tag.className = 'tag'
    tag.textContent = 'pre-made'
    figure.append(tag)
  }
  container.replaceChildren(title, line, figure)
}
