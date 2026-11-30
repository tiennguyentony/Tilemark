/**
 * Product_Name validation for the Create_Screen (create-label task 17.2, Requirements 15.3
 * and 15.4). Pure, no DOM. The name never leaves the browser except inside the QR code (15.7).
 */
import { MAX_PRODUCT_NAME_LENGTH } from './config'

export type ProductNameResult = { ok: true; name: string } | { ok: false; error: string }

/** Shown while the name is not accepted; states the accepted length (Requirement 15.4). */
export const PRODUCT_NAME_ERROR = `Use 1 to ${MAX_PRODUCT_NAME_LENGTH} characters`

/**
 * True when `text` is well-formed UTF-16 (no lone surrogate). Same result as
 * `String.prototype.isWellFormed`, which the ES2023 lib in tsconfig does not type.
 */
export function isWellFormedUtf16(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i)
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = i + 1 < text.length ? text.charCodeAt(i + 1) : -1
      if (next < 0xdc00 || next > 0xdfff) return false
      i++
    } else if (unit >= 0xdc00 && unit <= 0xdfff) {
      return false
    }
  }
  return true
}

/** Number of Unicode code points in `text`. */
export function codePointLength(text: string): number {
  let count = 0
  for (const _ of text) count++
  return count
}

/**
 * Trims `raw` and accepts it when it is well-formed UTF-16 and 1 to Max_Product_Name_Length
 * code points long. Returns the trimmed name, or the error that states the accepted length.
 * Names with a lone surrogate are rejected because `encodeURIComponent` throws on them.
 */
export function validateProductName(raw: string): ProductNameResult {
  const name = raw.trim()
  if (!isWellFormedUtf16(name)) return { ok: false, error: PRODUCT_NAME_ERROR }
  const length = codePointLength(name)
  if (length < 1 || length > MAX_PRODUCT_NAME_LENGTH) return { ok: false, error: PRODUCT_NAME_ERROR }
  return { ok: true, name }
}
