/**
 * Run_Stats rules (create-label Requirement 13.12 to 13.14, 24.4).
 *
 * Pure: the caller passes the provider, the thread count and the page's
 * crossOriginIsolated value; nothing here reads a global.
 */

/**
 * Multi_Threaded flag: true only for the `wasm` provider with more than 1 thread
 * on a cross-origin-isolated page (Requirement 13.13).
 */
export function isMultiThreaded(provider: string, numThreads: number, crossOriginIsolated: boolean): boolean {
  return provider === 'wasm' && numThreads > 1 && crossOriginIsolated === true
}

/**
 * Num_Threads default: min(4, hardwareConcurrency) on a cross-origin-isolated page,
 * else 1 (Requirement 13.14, 24.4). A hardwareConcurrency that is not a positive
 * number counts as 1.
 */
export function defaultNumThreads(crossOriginIsolated: boolean, hardwareConcurrency: number): number {
  if (crossOriginIsolated !== true) return 1
  const cores = Number.isFinite(hardwareConcurrency) && hardwareConcurrency >= 1 ? Math.floor(hardwareConcurrency) : 1
  return Math.min(4, cores)
}
