// @vitest-environment happy-dom
// Result_View helpers (create-label task 21.2, Requirements 17.2, 17.3, 17.5): the download
// name, the QR payload and the downloaded Blob.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { downloadName, scannerUrl } from '../qr'
import { createResultView, type ResultState } from '../resultView'

const ROOT = new URL('https://example.test/ShadowCode/')
const BUNDLE_ID = '20261129-0c5d0ac'

function resultState(overrides: Partial<ResultState> = {}): ResultState {
  return {
    kind: 'result',
    source: 'created',
    productId: 4242,
    productName: 'Tea & Toast',
    png: new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }),
    bundleId: BUNDLE_ID,
    ...overrides,
  }
}

describe('downloadName', () => {
  it('carries the Product_ID and the Bundle_ID', () => {
    expect(downloadName(1001, BUNDLE_ID)).toBe(`tilemark-1001-${BUNDLE_ID}.png`)
    expect(downloadName(4294967295, 'b-2')).toBe('tilemark-4294967295-b-2.png')
  })
})

describe('Result_View', () => {
  const originalCreate = URL.createObjectURL
  const originalRevoke = URL.revokeObjectURL
  let created: unknown[]
  let revoked: string[]

  beforeEach(() => {
    created = []
    revoked = []
    URL.createObjectURL = (obj: Blob | MediaSource): string => {
      created.push(obj)
      return `blob:https://example.test/fake-${created.length}`
    }
    URL.revokeObjectURL = (url: string): void => {
      revoked.push(url)
    }
  })

  afterEach(() => {
    URL.createObjectURL = originalCreate
    URL.revokeObjectURL = originalRevoke
    document.body.replaceChildren()
  })

  function render(state: ResultState): HTMLElement {
    const container = document.createElement('div')
    document.body.append(container)
    createResultView(document, container).show({
      state,
      artworkUrl: state.source === 'created' ? 'https://example.test/sample.png' : null,
      scannerUrl: (id, name) => scannerUrl(id, name, ROOT),
    })
    return container
  }

  it('downloads the response Blob itself, under downloadName', () => {
    const state = resultState()
    const container = render(state)
    expect(created).toHaveLength(1)
    expect(created[0]).toBe(state.png)
    const link = container.querySelector<HTMLAnchorElement>('a.primary')!
    expect(link.getAttribute('href')).toBe('blob:https://example.test/fake-1')
    expect(link.getAttribute('download')).toBe(downloadName(state.productId, state.bundleId))
  })

  it('uses the pre-made label Blob and its Bundle_ID for a Pre_Made_Label', () => {
    const state = resultState({ source: 'pre-made', productId: 1001, productName: 'Hearth and Hex', bundleId: 'pre-b1' })
    const container = render(state)
    expect(created[0]).toBe(state.png)
    expect(container.querySelector('a.primary')!.getAttribute('download')).toBe('tilemark-1001-pre-b1.png')
  })

  it('puts scannerUrl(id, name) in the QR code', () => {
    const state = resultState()
    const container = render(state)
    const svg = container.querySelector('svg.qr')!
    const expected = scannerUrl(state.productId, state.productName, ROOT)
    expect(expected).toBe('https://example.test/ShadowCode/scan/#id=4242&name=Tea%20%26%20Toast')
    expect(svg.getAttribute('data-text')).toBe(expected)
  })

  it('revokes the previous object URL when another label is shown', () => {
    const container = document.createElement('div')
    const view = createResultView(document, container)
    const input = { artworkUrl: null, scannerUrl: (id: number, name: string) => scannerUrl(id, name, ROOT) }
    const first = resultState()
    view.show({ ...input, state: first })
    view.show({ ...input, state: first })
    expect(created).toHaveLength(1)
    view.show({ ...input, state: resultState({ productId: 7 }) })
    expect(created).toHaveLength(2)
    expect(revoked).toEqual(['blob:https://example.test/fake-1'])
  })
})
