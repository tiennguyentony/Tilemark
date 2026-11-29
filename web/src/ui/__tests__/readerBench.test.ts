// Unit tests for benchLines, the pure display part of the Reader_Benchmark (create-label task 6.4,
// Requirement 24.5). The browser part (loadTileReader, canvas decode) needs a browser and is checked by hand.
import { describe, expect, it } from 'vitest'
import { benchStats } from '../benchStats'
import { benchLines, type BenchResult } from '../readerBench'

const base: BenchResult = {
  requested: ['webgpu', 'wasm'],
  bundleId: '20261129-0c5d0ac',
  provider: 'wasm',
  numThreads: 1,
  crossOriginIsolated: false,
  multiThreaded: false,
  sessionCreateMs: 812.34,
  tile: { row: 0, col: 0, x: 168, y: 168 },
  stats: benchStats(Array.from({ length: 20 }, (_, i) => i + 1)),
  decoded: { id: 1001, correctedBits: 0 },
  expectedId: 1001,
}

describe('benchLines', () => {
  it('shows every value on its own line: Run_Stats, session create, 20 runs, median, mean, decode', () => {
    const lines = benchLines(base)
    expect(lines).toContain('provider wasm')
    expect(lines).toContain('numThreads 1')
    expect(lines).toContain('crossOriginIsolated false')
    expect(lines).toContain('multiThreaded false')
    expect(lines).toContain('session create 812.3 ms')
    expect(lines.filter((l) => l.startsWith('run '))).toHaveLength(20)
    expect(lines).toContain('run  1 1.0 ms')
    expect(lines).toContain('run 20 20.0 ms')
    expect(lines).toContain('median 10.5 ms')
    expect(lines).toContain('mean 10.5 ms')
    expect(lines).toContain('decoded ID 1001 (0 bits corrected)')
    expect(lines.at(-1)).toBe('decodes to 1001 yes')
    for (const l of lines) {
      expect(l).not.toContain('\n')
      expect(l).not.toMatch(/[.!]$/)
    }
  })

  it('says no when the tile does not read or reads another ID', () => {
    expect(benchLines({ ...base, decoded: null })).toContain('decoded no read')
    expect(benchLines({ ...base, decoded: null }).at(-1)).toBe('decodes to 1001 no')
    expect(benchLines({ ...base, decoded: { id: 1002, correctedBits: 3 } }).at(-1)).toBe('decodes to 1001 no')
  })
})
