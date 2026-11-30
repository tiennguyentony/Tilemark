// @vitest-environment happy-dom
/**
 * Client-side upload checks (create-label task 27.2, Requirements 15.5, 15.9; Delivery_Group 5).
 *
 * - `checkUpload`: the 10 MiB limit (exactly 10 MiB accepted, one byte more rejected), PNG and
 *   JPEG accepted, GIF rejected.
 * - `requestLabel` with a Blob (an `artwork` part, no `sample_id`) is in labelClient.test.ts,
 *   which runs in Node: happy-dom's FormData drops the file name of a Blob part.
 * - The real create page (`create/index.html` + main.ts + createScreen.ts), booted in happy-dom
 *   with a stubbed `fetch`: the upload control is hidden for health `uploads: false`, and a
 *   rejected file shows the limit and sends no Label_Request.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  checkUpload,
  MAX_UPLOAD_BYTES,
  UPLOAD_TOO_LARGE,
  UPLOAD_WRONG_TYPE,
  uploadOffered,
} from '../upload'

// The Reader_Core is not under test here; a load that never settles keeps the page in its
// "reader loading" state, where the form works and Create waits for the reader.
vi.mock('../../../reader/browser', () => ({
  loadTileReader: () => new Promise(() => {}),
}))

const SERVER = 'https://label.example.test'
const MIB = 1024 * 1024

describe('checkUpload', () => {
  it('accepts exactly 10 MiB and rejects 10 MiB + 1 byte with the limit', () => {
    expect(MAX_UPLOAD_BYTES).toBe(10 * MIB)
    expect(checkUpload({ size: 10 * MIB, type: 'image/png', name: 'a.png' })).toEqual({ ok: true })
    const over = checkUpload({ size: 10 * MIB + 1, type: 'image/png', name: 'a.png' })
    expect(over).toEqual({ ok: false, message: UPLOAD_TOO_LARGE })
    expect(UPLOAD_TOO_LARGE).toContain('10 MiB')
  })

  it('accepts a PNG and a JPEG', () => {
    expect(checkUpload({ size: 1000, type: 'image/png', name: 'art.png' })).toEqual({ ok: true })
    expect(checkUpload({ size: 1000, type: 'image/jpeg', name: 'art.jpg' })).toEqual({ ok: true })
  })

  it('rejects a GIF with a message that names the accepted types and the limit', () => {
    const gif = checkUpload({ size: 1000, type: 'image/gif', name: 'art.gif' })
    expect(gif).toEqual({ ok: false, message: UPLOAD_WRONG_TYPE })
    expect(UPLOAD_WRONG_TYPE).toMatch(/PNG or JPEG/)
    expect(UPLOAD_WRONG_TYPE).toContain('10 MiB')
  })

  it('offers the control only for health uploads: true', () => {
    expect(uploadOffered(true)).toBe(true)
    expect(uploadOffered(false)).toBe(false)
    expect(uploadOffered(null)).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// The real page: create/index.html, booted by importing main.ts.
// ---------------------------------------------------------------------------

const PAGE = readFileSync(join(__dirname, '..', '..', '..', '..', 'create', 'index.html'), 'utf8')

/** Puts the page's site-root meta tag and its body (without the module script) in the document. */
function mountPage() {
  const meta = /<meta name="tilemark-site-root"[^>]*>/.exec(PAGE)
  const body = /<body[^>]*>([\s\S]*)<\/body>/.exec(PAGE)
  if (!meta || !body) throw new Error('create/index.html: no site-root meta or no body')
  document.head.innerHTML = meta[0]
  document.body.innerHTML = body[1].replace(/<script[\s\S]*?<\/script>/g, '')
}

/** Boots main.ts with a fetch that answers /health with `uploads` and records every request. */
async function bootPage(uploads: boolean) {
  mountPage()
  const requests: string[] = []
  vi.stubEnv('VITE_LABEL_SERVER_URL', SERVER)
  vi.stubGlobal('fetch', async (input: string) => {
    requests.push(input)
    if (input === `${SERVER}/health`) {
      return new Response(
        JSON.stringify({ status: 'ok', bundle_id: '20261129-0c5d0ac', samples: ['sample_01'], uploads }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }
    return new Response(JSON.stringify({ error: 'unexpected' }), { status: 400 })
  })
  vi.resetModules()
  await import('../main')
  const debug = document.getElementById('debug')!
  // main.ts renders once more when the health answer arrives; the samples list fills then.
  await vi.waitFor(() => expect(document.querySelectorAll('#samples input').length).toBe(1))
  expect(debug.textContent).toContain('bundle')
  return { requests }
}

/** Chooses a file in the upload input the way the browser does: set `files`, fire `change`. */
function choose(file: File) {
  const input = document.getElementById('upload-input') as HTMLInputElement
  Object.defineProperty(input, 'files', { configurable: true, value: [file] })
  input.dispatchEvent(new Event('change'))
}

describe('create page upload control', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    document.head.replaceChildren()
    document.body.replaceChildren()
  })

  it('is hidden when the health check reports uploads: false', async () => {
    await bootPage(false)
    expect((document.getElementById('upload') as HTMLLabelElement).hidden).toBe(true)
    expect((document.getElementById('upload-input') as HTMLInputElement).disabled).toBe(true)
  })

  it('is shown, labelled experimental, when the health check reports uploads: true', async () => {
    await bootPage(true)
    const upload = document.getElementById('upload') as HTMLLabelElement
    expect(upload.hidden).toBe(false)
    expect(upload.textContent).toContain('experimental')
  })

  it('shows the limit and sends no Label_Request for a GIF', async () => {
    const { requests } = await bootPage(true)
    choose(new File([new Uint8Array([0x47, 0x49, 0x46, 0x38])], 'art.gif', { type: 'image/gif' }))
    expect(document.getElementById('upload-error')!.textContent).toBe(UPLOAD_WRONG_TYPE)
    expect(document.getElementById('upload')!.classList.contains('selected')).toBe(false)
    await new Promise((r) => setTimeout(r, 0))
    expect(requests).toEqual([`${SERVER}/health`])
  })

  it('shows the limit and sends no Label_Request for a PNG of 10 MiB + 1 byte', async () => {
    const { requests } = await bootPage(true)
    choose(new File([new Uint8Array(MAX_UPLOAD_BYTES + 1)], 'big.png', { type: 'image/png' }))
    expect(document.getElementById('upload-error')!.textContent).toBe(UPLOAD_TOO_LARGE)
    await new Promise((r) => setTimeout(r, 0))
    expect(requests).toEqual([`${SERVER}/health`])
  })
})
