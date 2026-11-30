/**
 * Create_Screen configuration (create-label task 17.1). Every value the Create_Screen,
 * Self_Check, Result_View and fallback use lives here. Pure: no DOM, no fetch.
 */
import { LABEL_LAYOUT } from '../../reader/layout'

/**
 * Checks a Self_Check_Threshold: an integer in [1, number of Whole_Tiles] (Requirement 16.5).
 * Throws a RangeError otherwise.
 */
export function parseSelfCheckThreshold(
  value: unknown,
  wholeTiles: number = LABEL_LAYOUT.wholeTiles.length,
): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > wholeTiles) {
    throw new RangeError(
      `Self_Check_Threshold must be an integer from 1 to ${wholeTiles}, got ${String(value)}`,
    )
  }
  return value
}

/** Passed Whole_Tiles needed to show the label: 2 of 2 (Decision 1, design D1, rule A). */
export const SELF_CHECK_THRESHOLD = parseSelfCheckThreshold(2)

/** Create_Attempts before the Create_Screen gives up and offers the Pre_Made_Labels. */
export const MAX_CREATE_ATTEMPTS = 3

/** Health request timeout (Requirement 20.9, Decisions 3 and 9). */
export const WAKE_TIMEOUT_MS = 30_000 // unmeasured

/** A pending request shows "waking up" after this long, until the first health 200 (20.2, Decision 4). */
export const WAKING_UP_AFTER_MS = 2_000

/** Warm label time (Requirement 20.11, Decisions 4 and 9). */
export const LABEL_TIME_MS = 20_000 // unmeasured

/** Timeout of every label request (Requirement 20.11, Decision 4). */
export const LABEL_REQUEST_TIMEOUT_MS = WAKE_TIMEOUT_MS + LABEL_TIME_MS

export const MAX_PRODUCT_NAME_LENGTH = 60

/** IDs of the Pre_Made_Labels in `web/public/premade/`. */
export const PRE_MADE_IDS: readonly number[] = Object.freeze([1001, 1002, 1003])

/** The model bundle the Self_Check reads with; the same as the race page's (Bundle_Switch). */
export const BUNDLE_ID = '20261129-0c5d0ac'

/**
 * The Scanner_Path: the Scan_Page route, relative to the site root (Requirement 17.7,
 * Decisions 5 and 22). The QR link is `<site root>scan/#id=…&name=…`.
 * The Scan_Page route must keep `location.hash`, and any redirect or base-path normalisation
 * in front of it must keep the hash too, or the Scan_Page loses the label's ID. The Vercel
 * `trailingSlash` redirect and the GitHub Pages directory redirect (`/ShadowCode/scan` →
 * `/ShadowCode/scan/`) keep it, because browsers carry the Fragment across a redirect whose
 * `Location` has none. Checked by `__tests__/scannerUrl.test.ts` (task 22).
 */
export const SCANNER_PATH = 'scan/'

/**
 * Checks a Server_URL (Requirement 21.3): an `https://` URL, or `http://localhost:<port>`
 * for local development. Returns it without a trailing slash, or null when it is empty or
 * not accepted (null means "no Server_URL", Requirement 20.5).
 */
export function parseServerUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const text = raw.trim()
  if (text === '') return null
  let url: URL
  try {
    url = new URL(text)
  } catch {
    return null
  }
  if (url.username !== '' || url.password !== '' || url.search !== '' || url.hash !== '') {
    return null
  }
  const https = url.protocol === 'https:' && url.hostname !== ''
  const localhost = url.protocol === 'http:' && url.hostname === 'localhost' && url.port !== ''
  if (!https && !localhost) return null
  return url.href.replace(/\/+$/, '')
}

/** The Server_URL of this build, from `VITE_LABEL_SERVER_URL`; null when unset or invalid. */
export function serverUrl(): string | null {
  return parseServerUrl(import.meta.env.VITE_LABEL_SERVER_URL as string | undefined)
}
