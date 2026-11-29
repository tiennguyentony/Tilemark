/**
 * Statistics for the Reader_Benchmark on the Measure_Page (create-label task 6.2,
 * Requirement 24.5, Decision 16). Pure: no DOM, no clock.
 */

export interface BenchStats {
  /** Number of timed runs. */
  runs: number
  /** Each run's time in ms, in run order (a copy of the input). */
  each: number[]
  /** Middle value; for an even count, the mean of the two middle values. */
  median: number
  mean: number
  min: number
  max: number
}

/** Summarise run times in milliseconds. Throws on an empty list. */
export function benchStats(ms: readonly number[]): BenchStats {
  if (ms.length === 0) throw new Error('benchStats: no runs to summarise')
  const each = [...ms]
  const sorted = [...ms].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  const median = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
  const mean = each.reduce((sum, v) => sum + v, 0) / each.length
  return { runs: each.length, each, median, mean, min: sorted[0], max: sorted[sorted.length - 1] }
}
