// Make a label reducer (web-ui spec tasks 5.2 and 5.3, Requirements 4.1 to 4.5).
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import {
  downloadName,
  initialMakeState,
  MAKE_COPY,
  makeReducer,
  MAX_UPLOAD_BYTES,
  shouldSend,
  type MakeEvent,
  type MakeState,
} from '../makeState'

const run = (events: MakeEvent[], from: MakeState = initialMakeState()) => events.reduce(makeReducer, from)
const result = { id: 1004, name: 'Oat Bar', markedUrl: 'https://cdn.example/m.png', originalUrl: 'https://cdn.example/o.png' }

describe('form (4.1, 4.2)', () => {
  it('starts on the form with the first preset chosen', () => {
    const s = initialMakeState()
    expect(s.phase).toBe('form')
    expect(s.artwork).toEqual({ kind: 'preset', index: 0 })
  })

  it('an empty name shows "Add a product name" and does not submit', () => {
    const before = run([{ type: 'setName', name: '   ' }])
    const after = makeReducer(before, { type: 'submit' })
    expect(after.phase).toBe('form')
    expect(after.nameError).toBe('Add a product name')
    expect(shouldSend(before, after)).toBe(false)
  })

  it('typing a name clears the error', () => {
    const s = run([{ type: 'submit' }, { type: 'setName', name: 'O' }])
    expect(s.nameError).toBeNull()
  })

  it('accepts PNG and JPG uploads and refuses others or large files', () => {
    expect(run([{ type: 'chooseUpload', fileName: 'a.png', fileType: 'image/png', size: 10 }]).artwork).toEqual({ kind: 'upload', fileName: 'a.png' })
    expect(run([{ type: 'chooseUpload', fileName: 'a.jpg', fileType: 'image/jpeg', size: 10 }]).artwork.kind).toBe('upload')
    const gif = run([{ type: 'chooseUpload', fileName: 'a.gif', fileType: 'image/gif', size: 10 }])
    expect(gif.artwork).toEqual({ kind: 'preset', index: 0 })
    expect(gif.artworkError).toBe(MAKE_COPY.artworkType)
    expect(run([{ type: 'chooseUpload', fileName: 'a.png', fileType: 'image/png', size: MAX_UPLOAD_BYTES + 1 }]).artworkError).toBe(MAKE_COPY.artworkSize)
  })

  it('chooses presets 0 to 2 only', () => {
    expect(run([{ type: 'choosePreset', index: 2 }]).artwork).toEqual({ kind: 'preset', index: 2 })
    expect(run([{ type: 'choosePreset', index: 3 }]).artwork).toEqual({ kind: 'preset', index: 0 })
  })
})

describe('marking and result (4.3, 4.4)', () => {
  it('a valid submit sends, then progress from the service drives the bar', () => {
    const before = run([{ type: 'setName', name: 'Oat Bar' }])
    const sent = makeReducer(before, { type: 'submit' })
    expect(shouldSend(before, sent)).toBe(true)
    expect(sent.phase).toBe('submitting')
    const marking = run([{ type: 'accepted' }, { type: 'progress', fraction: 0.4 }], sent)
    expect(marking.phase).toBe('marking')
    expect(marking.progress).toBe(0.4)
    expect(makeReducer(marking, { type: 'progress', fraction: 0.2 }).progress).toBe(0.4) // never goes back
  })

  it('done shows the result', () => {
    const s = run([{ type: 'setName', name: 'Oat Bar' }, { type: 'submit' }, { type: 'progress', fraction: 0.5 }, { type: 'done', result }])
    expect(s.phase).toBe('result')
    expect(s.result).toEqual(result)
  })

  it('a second submit while marking is ignored', () => {
    const s = run([{ type: 'setName', name: 'Oat Bar' }, { type: 'submit' }])
    expect(makeReducer(s, { type: 'submit' })).toBe(s)
  })
})

describe('failure (4.5)', () => {
  it('returns to the form with the name and artwork kept and the error shown', () => {
    const error = { message: 'The label took too long. Try again', technical: 'no result after 60 s' }
    const s = run([
      { type: 'setName', name: 'Oat Bar' },
      { type: 'chooseUpload', fileName: 'mine.png', fileType: 'image/png', size: 100 },
      { type: 'submit' },
      { type: 'progress', fraction: 0.7 },
      { type: 'failed', error },
    ])
    expect(s.phase).toBe('form')
    expect(s.name).toBe('Oat Bar')
    expect(s.artwork).toEqual({ kind: 'upload', fileName: 'mine.png' })
    expect(s.error).toEqual(error)
    expect(s.progress).toBeNull()
    // The next submit clears the error.
    expect(makeReducer(s, { type: 'submit' }).error).toBeNull()
  })

  it('a failure always lands on the form with the inputs it had', () => {
    const event: fc.Arbitrary<MakeEvent> = fc.oneof(
      fc.string({ maxLength: 8 }).map((name) => ({ type: 'setName', name }) as const),
      fc.nat(4).map((index) => ({ type: 'choosePreset', index }) as const),
      fc.constant({ type: 'submit' } as const),
      fc.constant({ type: 'accepted' } as const),
      fc.double({ min: -1, max: 2, noNaN: true }).map((fraction) => ({ type: 'progress', fraction }) as const),
    )
    fc.assert(
      fc.property(fc.array(event, { maxLength: 20 }), (events) => {
        const s = run(events)
        if (s.progress !== null) {
          expect(s.progress).toBeGreaterThanOrEqual(0)
          expect(s.progress).toBeLessThanOrEqual(1)
        }
        const failed = makeReducer(s, { type: 'failed', error: { message: 'm', technical: 't' } })
        if (s.phase === 'submitting' || s.phase === 'marking') {
          expect(failed.phase).toBe('form')
          expect(failed.name).toBe(s.name)
          expect(failed.artwork).toEqual(s.artwork)
        } else {
          expect(failed).toBe(s)
        }
      }),
    )
  })
})

describe('downloadName', () => {
  it('is tilemark-<id>.png', () => {
    expect(downloadName(1004)).toBe('tilemark-1004.png')
  })
})
