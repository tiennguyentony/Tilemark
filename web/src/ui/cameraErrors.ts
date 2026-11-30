/**
 * Camera failures as plain copy (web-ui spec task 2.3, Requirements 3.3, 3.4, 5.1).
 * Used by Scan and Camera check. Pure: no DOM, no navigator.
 *
 * Each failure has a short status ("Camera blocked"), one plain line, optional steps, and the
 * browser's `name: message` as the technical line, shown muted in mono (A-Handoff "Error message").
 * Copy rules: present tense, no exclamation marks, no trailing period.
 */

export type CameraErrorKind = 'insecure' | 'blocked' | 'missing' | 'busy' | 'stopped' | 'failed'

export interface CameraErrorCopy {
  readonly kind: CameraErrorKind
  /** The status line, next to the dot, in the error colour. */
  readonly status: string
  /** The one plain line under it. */
  readonly message: string
  /** How to fix it, when there is something to do in the browser. */
  readonly steps?: string
  /** `name: message` of the browser error, or a description of what is missing. */
  readonly technical: string
}

/** Steps to allow the camera in Chrome on Android (A-Scan-Denied). */
export const CHROME_ALLOW_STEPS = 'In Chrome, tap the icon left of the address, then Permissions, then Camera'

/** `name: message`, or just the name when the message is empty. */
export function technicalLine(err: unknown): string {
  if (err instanceof Error || (typeof err === 'object' && err !== null && 'name' in err)) {
    const e = err as { name?: unknown; message?: unknown }
    const name = typeof e.name === 'string' && e.name !== '' ? e.name : 'Error'
    const message = typeof e.message === 'string' ? e.message.trim() : ''
    return message === '' ? name : `${name}: ${message}`
  }
  const text = String(err).trim()
  return text === '' ? 'Error' : `Error: ${text}`
}

/** `getUserMedia` does not exist: the page is not a secure context, or the browser has no camera API. */
export function cameraUnavailableCopy(isSecureContext: boolean): CameraErrorCopy {
  return Object.freeze({
    kind: 'insecure' as const,
    status: 'Camera unavailable',
    message: 'This page needs HTTPS to use the camera',
    technical: isSecureContext
      ? 'navigator.mediaDevices.getUserMedia is not available in this browser'
      : 'navigator.mediaDevices is undefined: the page is not a secure context (HTTPS or localhost)',
  })
}

/** The video track ended (camera unplugged, or taken by another app or tab). */
export function cameraStoppedCopy(detail = 'MediaStreamTrack ended'): CameraErrorCopy {
  return Object.freeze({
    kind: 'stopped' as const,
    status: 'Camera stopped',
    message: 'Camera stopped. Reload to continue',
    technical: detail,
  })
}

/** A rejected `getUserMedia` call. */
export function cameraErrorCopy(err: unknown): CameraErrorCopy {
  const technical = technicalLine(err)
  const name = typeof err === 'object' && err !== null && 'name' in err ? String((err as { name: unknown }).name) : ''
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError': // older Chrome
    case 'SecurityError':
      return Object.freeze({
        kind: 'blocked' as const,
        status: 'Camera blocked',
        message: 'Allow camera access for this site, then reload',
        steps: CHROME_ALLOW_STEPS,
        technical,
      })
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return Object.freeze({
        kind: 'missing' as const,
        status: 'No camera',
        message: 'No camera found. Connect one, then reload',
        technical,
      })
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return Object.freeze({
        kind: 'busy' as const,
        status: 'Camera busy',
        message: 'Another app is using the camera. Close it, then reload',
        technical,
      })
    default:
      return Object.freeze({
        kind: 'failed' as const,
        status: 'Camera off',
        message: 'The camera did not start. Reload to try again',
        technical,
      })
  }
}
