import { describe, expect, it } from 'vitest'
import { LABEL_LAYOUT } from '../../reader/layout'
import { BUNDLE_ID as RACE_BUNDLE_ID } from '../../race/readerSource'
import {
  BUNDLE_ID,
  LABEL_REQUEST_TIMEOUT_MS,
  LABEL_TIME_MS,
  SCANNER_PATH,
  SELF_CHECK_THRESHOLD,
  WAKE_TIMEOUT_MS,
  parseSelfCheckThreshold,
  parseServerUrl,
  serverUrl,
} from '../create/config'

// create-label task 17.1 (Requirements 16.5, 17.7, 20.9, 20.11, 21.3).
describe('create config', () => {
  it('sets the approved values', () => {
    expect(SELF_CHECK_THRESHOLD).toBe(2)
    expect(LABEL_REQUEST_TIMEOUT_MS).toBe(WAKE_TIMEOUT_MS + LABEL_TIME_MS)
    expect(SCANNER_PATH).toBe('scan/')
    expect(BUNDLE_ID).toBe(RACE_BUNDLE_ID)
  })

  it('accepts a Self_Check_Threshold only from 1 to the number of Whole_Tiles', () => {
    const n = LABEL_LAYOUT.wholeTiles.length
    expect(parseSelfCheckThreshold(1)).toBe(1)
    expect(parseSelfCheckThreshold(n)).toBe(n)
    for (const bad of [0, n + 1, 1.5, Number.NaN, '2', undefined]) {
      expect(() => parseSelfCheckThreshold(bad)).toThrow(RangeError)
    }
  })

  it('accepts https and http://localhost:<port> Server_URLs, without a trailing slash', () => {
    expect(parseServerUrl('https://label-abc.a.run.app')).toBe('https://label-abc.a.run.app')
    expect(parseServerUrl(' https://label-abc.a.run.app/ ')).toBe('https://label-abc.a.run.app')
    expect(parseServerUrl('https://x.example/api/')).toBe('https://x.example/api')
    expect(parseServerUrl('http://localhost:8080/')).toBe('http://localhost:8080')
  })

  it('returns null for an empty or not accepted Server_URL', () => {
    for (const bad of [
      undefined,
      '',
      '   ',
      'not a url',
      'http://example.com',
      'http://localhost',
      'http://127.0.0.1:8080',
      'ftp://example.com',
      'https://user:pw@example.com',
      'https://example.com/?a=1',
      'https://example.com/#x',
    ]) {
      expect(parseServerUrl(bad)).toBeNull()
    }
  })

  it('serverUrl reads VITE_LABEL_SERVER_URL through parseServerUrl', () => {
    expect(serverUrl()).toBe(parseServerUrl(import.meta.env.VITE_LABEL_SERVER_URL))
  })
})
