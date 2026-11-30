// Unit tests for benchStats (create-label task 6.3, Requirement 24.5).
import { describe, expect, it } from 'vitest'
import { benchStats } from '../benchStats'

describe('benchStats', () => {
  it('summarises an odd count: median is the middle value', () => {
    const s = benchStats([30, 10, 20, 50, 40])
    expect(s.runs).toBe(5)
    expect(s.median).toBe(30)
    expect(s.mean).toBe(30)
    expect(s.min).toBe(10)
    expect(s.max).toBe(50)
  })

  it('summarises an even count: median is the mean of the two middle values', () => {
    const s = benchStats([8, 2, 6, 4])
    expect(s.runs).toBe(4)
    expect(s.median).toBe(5)
    expect(s.mean).toBe(5)
    expect(s.min).toBe(2)
    expect(s.max).toBe(8)
  })

  it('gives a mean that differs from the median on a skewed list', () => {
    const s = benchStats([1, 2, 3, 100])
    expect(s.median).toBe(2.5)
    expect(s.mean).toBe(26.5)
  })

  it('handles a single run', () => {
    expect(benchStats([12.5])).toEqual({ runs: 1, each: [12.5], median: 12.5, mean: 12.5, min: 12.5, max: 12.5 })
  })

  it('rejects an empty list', () => {
    expect(() => benchStats([])).toThrow()
  })

  it('returns each as a copy in run order', () => {
    const input = [30, 10, 20]
    const s = benchStats(input)
    expect(s.each).toEqual([30, 10, 20])
    expect(s.each).not.toBe(input)
    input[0] = 999
    input.push(5)
    expect(s.each).toEqual([30, 10, 20])
    expect(input).toEqual([999, 10, 20, 5])
  })

  it('does not reorder the input', () => {
    const input = [3, 1, 2]
    benchStats(input)
    expect(input).toEqual([3, 1, 2])
  })
})
