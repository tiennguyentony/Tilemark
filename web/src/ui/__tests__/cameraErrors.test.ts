// Camera error copy (web-ui spec task 2.3, Requirements 3.3, 3.4, 5.1).
import { describe, expect, it } from 'vitest'
import {
  CHROME_ALLOW_STEPS,
  cameraErrorCopy,
  cameraStoppedCopy,
  cameraUnavailableCopy,
  technicalLine,
  type CameraErrorCopy,
} from '../cameraErrors'

const domError = (name: string, message: string) => Object.assign(new Error(message), { name })

describe('cameraErrorCopy', () => {
  it('NotAllowedError is "Camera blocked" with the Chrome steps and the technical line', () => {
    expect(cameraErrorCopy(domError('NotAllowedError', 'Permission denied'))).toEqual({
      kind: 'blocked',
      status: 'Camera blocked',
      message: 'Allow camera access for this site, then reload',
      steps: CHROME_ALLOW_STEPS,
      technical: 'NotAllowedError: Permission denied',
    })
  })

  it('maps the other getUserMedia failures', () => {
    expect(cameraErrorCopy(domError('SecurityError', 'blocked by policy')).kind).toBe('blocked')
    expect(cameraErrorCopy(domError('NotFoundError', 'Requested device not found')).kind).toBe('missing')
    expect(cameraErrorCopy(domError('OverconstrainedError', '')).kind).toBe('missing')
    expect(cameraErrorCopy(domError('NotReadableError', 'Could not start video source')).kind).toBe('busy')
    expect(cameraErrorCopy(domError('TypeError', 'bad constraints')).kind).toBe('failed')
    expect(cameraErrorCopy('weird').technical).toBe('Error: weird')
  })

  it('works on DOMException-like objects that are not Error instances', () => {
    expect(cameraErrorCopy({ name: 'NotAllowedError', message: 'Permission dismissed' }).technical).toBe(
      'NotAllowedError: Permission dismissed',
    )
  })
})

describe('technicalLine', () => {
  it('is name: message, or the name alone', () => {
    expect(technicalLine(domError('NotAllowedError', ' Permission denied '))).toBe('NotAllowedError: Permission denied')
    expect(technicalLine(domError('AbortError', ''))).toBe('AbortError')
    expect(technicalLine('')).toBe('Error')
  })
})

describe('unavailable and stopped', () => {
  it('no getUserMedia asks for HTTPS and says why', () => {
    const insecure = cameraUnavailableCopy(false)
    expect(insecure.message).toBe('This page needs HTTPS to use the camera')
    expect(insecure.technical).toMatch(/not a secure context/)
    expect(cameraUnavailableCopy(true).technical).toMatch(/not available in this browser/)
  })

  it('a stopped track says to reload', () => {
    expect(cameraStoppedCopy().message).toBe('Camera stopped. Reload to continue')
  })
})

describe('copy rules', () => {
  const all: CameraErrorCopy[] = [
    ...['NotAllowedError', 'NotFoundError', 'NotReadableError', 'Other'].map((n) => cameraErrorCopy(domError(n, 'x'))),
    cameraUnavailableCopy(false),
    cameraStoppedCopy(),
  ]
  it('has no exclamation marks and no trailing period', () => {
    for (const c of all) {
      for (const text of [c.status, c.message, c.steps ?? '']) {
        expect(text).not.toMatch(/!/)
        expect(text).not.toMatch(/\.$/)
      }
    }
  })
})
