// create-label task 18.4: edge cases of the Fragment_Codec (Requirements 18.3, 18.4).
import { describe, expect, it } from 'vitest'
import { FRAGMENT_MAX_ID, FRAGMENT_MAX_NAME_LENGTH, formatFragment, parseFragment } from '../fragment'

describe('parseFragment accepts', () => {
  it('a plain Fragment, with or without the leading #', () => {
    expect(parseFragment('#id=1001&name=Hearth%20and%20Hex')).toEqual({ id: 1001, name: 'Hearth and Hex' })
    expect(parseFragment('id=1001&name=Tea')).toEqual({ id: 1001, name: 'Tea' })
  })

  it('the ID range ends and a 60-code-point name', () => {
    const name = '\u{1F600}'.repeat(FRAGMENT_MAX_NAME_LENGTH)
    expect(parseFragment(`#id=1&name=${encodeURIComponent(name)}`)).toEqual({ id: 1, name })
    expect(parseFragment(`#id=${FRAGMENT_MAX_ID}&name=x`)).toEqual({ id: FRAGMENT_MAX_ID, name: 'x' })
  })

  it('pairs in either order and ignores other keys', () => {
    expect(parseFragment('#name=x&other=1&id=7')).toEqual({ id: 7, name: 'x' })
  })
})

describe('parseFragment returns null for', () => {
  const cases: Array<[string, string]> = [
    ['missing id', '#name=x'],
    ['empty id', '#id=&name=x'],
    ['id=0', '#id=0&name=x'],
    ['id=01', '#id=01&name=x'],
    ['id=+1', '#id=+1&name=x'],
    ['id=-1', '#id=-1&name=x'],
    ['id= 1', '#id= 1&name=x'],
    ['id=1 (trailing space)', '#id=1 &name=x'],
    ['id=%201 (encoded space)', '#id=%201&name=x'],
    ['id=1.0', '#id=1.0&name=x'],
    ['id=1e3', '#id=1e3&name=x'],
    ['id=0x10', '#id=0x10&name=x'],
    ['id=4294967296', '#id=4294967296&name=x'],
    ['an 11-digit id', '#id=10000000000&name=x'],
    ['duplicate id', '#id=1&id=1&name=x'],
    ['duplicate name', '#id=1&name=x&name=x'],
    ['empty name', '#id=1&name='],
    ['name without =', '#id=1&name'],
    ['missing name', '#id=1'],
    ['bad escape %', '#id=1&name=%'],
    ['bad escape %G0', '#id=1&name=%G0'],
    ['bad escape %E2%82 (truncated UTF-8)', '#id=1&name=%E2%82'],
    ['encoded lone surrogate', '#id=1&name=%ED%A0%80'],
    ['raw lone surrogate', '#id=1&name=\uD800'],
    ['61-code-point name', `#id=1&name=${'a'.repeat(FRAGMENT_MAX_NAME_LENGTH + 1)}`],
    ['61-code-point astral name', `#id=1&name=${encodeURIComponent('\u{1F600}'.repeat(FRAGMENT_MAX_NAME_LENGTH + 1))}`],
    ['empty string', ''],
    ['bare #', '#'],
  ]
  it.each(cases)('%s', (_label, hash) => {
    expect(parseFragment(hash)).toBeNull()
  })
})

describe('formatFragment', () => {
  it('formats the id in decimal and percent-encodes the name', () => {
    expect(formatFragment(1001, 'Tea & Co #1')).toBe('#id=1001&name=Tea%20%26%20Co%20%231')
  })

  it.each([0, -1, 1.5, FRAGMENT_MAX_ID + 1, Number.NaN, Number.POSITIVE_INFINITY])(
    'throws RangeError for id %s',
    (id) => {
      expect(() => formatFragment(id, 'x')).toThrow(RangeError)
    },
  )

  it.each([
    ['an empty name', ''],
    ['a 61-code-point name', 'a'.repeat(FRAGMENT_MAX_NAME_LENGTH + 1)],
    ['a lone high surrogate', '\uD800'],
    ['a lone low surrogate', 'a\uDC00'],
  ])('throws RangeError for %s', (_label, name) => {
    expect(() => formatFragment(1, name)).toThrow(RangeError)
  })

  it('accepts a 60-code-point name', () => {
    expect(() => formatFragment(1, '\u{1F600}'.repeat(FRAGMENT_MAX_NAME_LENGTH))).not.toThrow()
  })
})
