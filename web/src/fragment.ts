/**
 * Fragment_Codec (create-label task 18.1, Requirement 18). Formats and parses the URL fragment
 * `#id=<decimal Product_ID>&name=<encodeURIComponent(Product_Name)>` that the label's QR code
 * carries to the Scan_Page.
 *
 * No imports (Requirement 18.6, R13): this module is pure string code with no UI, DOM or
 * camera dependency.
 */

/**
 * Largest Product_Name length in Unicode code points. Must equal `MAX_PRODUCT_NAME_LENGTH`
 * in `web/src/ui/create/config.ts`; it is a local copy because this module imports nothing.
 */
export const FRAGMENT_MAX_NAME_LENGTH = 60

/** Smallest and largest Product_ID a Fragment may carry: [1, 2^32 − 1]. */
export const FRAGMENT_MIN_ID = 1
export const FRAGMENT_MAX_ID = 0xffffffff

/** Decimal, no sign, no leading zero, no white space, at most 10 digits. */
const ID_PATTERN = /^[1-9][0-9]{0,9}$/

function isValidId(id: number): boolean {
  return Number.isInteger(id) && id >= FRAGMENT_MIN_ID && id <= FRAGMENT_MAX_ID
}

/** Number of Unicode code points in `text`. */
function codePointLength(text: string): number {
  let count = 0
  for (const _ of text) count++
  return count
}

/** True when `text` holds no lone surrogate (every high surrogate is followed by a low one). */
function isWellFormed(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i)
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = i + 1 < text.length ? text.charCodeAt(i + 1) : 0
      if (next < 0xdc00 || next > 0xdfff) return false
      i++
    } else if (unit >= 0xdc00 && unit <= 0xdfff) {
      return false
    }
  }
  return true
}

function isValidName(name: string): boolean {
  const length = codePointLength(name)
  return length >= 1 && length <= FRAGMENT_MAX_NAME_LENGTH
}

/**
 * Returns `#id=<id>&name=<encodeURIComponent(name)>` (Requirement 18.1). Throws `RangeError`
 * when `id` is not an integer in [1, 2^32 − 1], when `name` is not 1 to 60 code points, or when
 * `name` holds a lone surrogate (which `encodeURIComponent` cannot encode).
 */
export function formatFragment(id: number, name: string): string {
  if (!isValidId(id)) throw new RangeError(`Product_ID must be an integer in [1, ${FRAGMENT_MAX_ID}]`)
  if (typeof name !== 'string' || !isValidName(name)) {
    throw new RangeError(`Product_Name must be 1 to ${FRAGMENT_MAX_NAME_LENGTH} code points`)
  }
  let encoded: string
  try {
    encoded = encodeURIComponent(name)
  } catch {
    throw new RangeError('Product_Name must be well-formed UTF-16')
  }
  return `#id=${id}&name=${encoded}`
}

/**
 * Parses a Fragment such as `location.hash`. Returns `{ id, name }`, or `null` when the Fragment
 * is not valid (Requirements 18.3, 18.4). Never throws (Requirement 18.5).
 *
 * One leading `#` is stripped; pairs are split on `&` and each pair at its first `=` (a pair
 * without `=` has an empty value). Exactly one `id` and exactly one `name` are required; other
 * keys are ignored. A decoded name holding a lone surrogate is rejected. The name is not trimmed, so every name `formatFragment` accepts parses back
 * unchanged (Requirement 18.2).
 */
export function parseFragment(hash: string): { id: number; name: string } | null {
  try {
    if (typeof hash !== 'string') return null
    const body = hash.startsWith('#') ? hash.slice(1) : hash

    const ids: string[] = []
    const names: string[] = []
    for (const pair of body.split('&')) {
      const eq = pair.indexOf('=')
      const key = eq < 0 ? pair : pair.slice(0, eq)
      const value = eq < 0 ? '' : pair.slice(eq + 1)
      if (key === 'id') ids.push(value)
      else if (key === 'name') names.push(value)
    }
    if (ids.length !== 1 || names.length !== 1) return null

    const rawId = ids[0]
    if (!ID_PATTERN.test(rawId)) return null
    const id = Number(rawId)
    if (!isValidId(id)) return null

    let name: string
    try {
      name = decodeURIComponent(names[0])
    } catch {
      return null
    }
    // A raw (unencoded) lone surrogate passes through decodeURIComponent unchanged.
    if (!isWellFormed(name) || !isValidName(name)) return null

    return { id, name }
  } catch {
    return null
  }
}
