// Unit tests for Product_Name validation (create-label task 17.5).
// **Validates: Requirements 15.3, 15.4**
import { describe, expect, it } from 'vitest'
import { MAX_PRODUCT_NAME_LENGTH } from '../config'
import {
  codePointLength,
  isWellFormedUtf16,
  PRODUCT_NAME_ERROR,
  validateProductName,
} from '../productName'

const rejected = { ok: false, error: PRODUCT_NAME_ERROR }

describe('validateProductName', () => {
  it('uses a limit of 60 and states it in the error', () => {
    expect(MAX_PRODUCT_NAME_LENGTH).toBe(60)
    expect(PRODUCT_NAME_ERROR).toBe('Use 1 to 60 characters')
  })

  it('rejects the empty string and white space only', () => {
    for (const raw of ['', ' ', '   ', '\t', '\n', ' \t\r\n ', '\u00a0', '\u3000', '\ufeff']) {
      expect(validateProductName(raw)).toEqual(rejected)
    }
  })

  it('accepts one character', () => {
    expect(validateProductName('a')).toEqual({ ok: true, name: 'a' })
  })

  it('accepts 60 code points and rejects 61', () => {
    const sixty = 'a'.repeat(60)
    expect(validateProductName(sixty)).toEqual({ ok: true, name: sixty })
    expect(validateProductName('a'.repeat(61))).toEqual(rejected)
  })

  it('counts an astral emoji as one code point', () => {
    const emoji = '\u{1F600}'
    expect(emoji.length).toBe(2)
    expect(codePointLength(emoji)).toBe(1)
    const sixty = emoji.repeat(60)
    expect(sixty.length).toBe(120)
    expect(validateProductName(sixty)).toEqual({ ok: true, name: sixty })
    expect(validateProductName(emoji.repeat(61))).toEqual(rejected)
    expect(validateProductName('a'.repeat(59) + emoji)).toEqual({
      ok: true,
      name: 'a'.repeat(59) + emoji,
    })
  })

  it('rejects a lone surrogate', () => {
    for (const raw of ['\ud800', '\udfff', 'ab\ud83d', '\ude00cd', 'a\ud83dz', '\ude00\ud83d']) {
      expect(isWellFormedUtf16(raw)).toBe(false)
      expect(validateProductName(raw)).toEqual(rejected)
    }
    expect(isWellFormedUtf16('a\u{1F600}b')).toBe(true)
  })

  it('trims leading and trailing white space and keeps inner white space', () => {
    expect(validateProductName('  Hearth and Hex \t\n')).toEqual({
      ok: true,
      name: 'Hearth and Hex',
    })
  })

  it('applies the length limit after trimming', () => {
    const sixty = 'b'.repeat(60)
    expect(validateProductName(`   ${sixty}   `)).toEqual({ ok: true, name: sixty })
    expect(validateProductName(` ${'b'.repeat(61)} `)).toEqual(rejected)
  })
})
