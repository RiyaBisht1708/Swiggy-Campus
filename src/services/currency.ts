/** Format INR with Indian grouping (e.g. ₹12,500) */
export function rupees(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0
  if (showDecimals && Math.abs(safe % 1) > 0.004) {
    return '₹' + safe.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  }
  return '₹' + Math.round(safe).toLocaleString('en-IN')
}

/** Round to 2 decimal places accurately */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

/**
 * Distribute an exact total (in ₹) across N participants with zero rounding drift.
 * Uses integer paise (or rupees when `wholeRupees = true`) and assigns remainder
 * cleanly to the first `remainder` entries (or organiser if placed first).
 */
export function distributeEvenly(total: number, count: number, wholeRupees = false): number[] {
  if (count <= 0) return []
  const factor = wholeRupees ? 1 : 100
  const scaled = Math.round(total * factor)
  const base = Math.floor(scaled / count)
  const rem = scaled - base * count
  return Array.from({ length: count }, (_, i) => (base + (i < rem ? 1 : 0)) / factor)
}

/**
 * Distribute a total proportionally according to weights, guaranteeing sum === total.
 */
export function distributeProportionally(total: number, weights: number[]): number[] {
  const n = weights.length
  if (n === 0) return []
  const weightSum = weights.reduce((a, b) => a + Math.max(0, b), 0)
  if (weightSum <= 0) return distributeEvenly(total, n)

  const totalPaise = Math.round(total * 100)
  const exact = weights.map(w => (Math.max(0, w) / weightSum) * totalPaise)
  const floors = exact.map(Math.floor)
  let remainder = totalPaise - floors.reduce((a, b) => a + b, 0)

  // Largest-remainder method (Hamilton) for fair rounding
  const order = exact
    .map((val, idx) => ({ idx, frac: val - floors[idx] }))
    .sort((a, b) => b.frac - a.frac)

  for (let i = 0; i < remainder; i++) {
    floors[order[i % n].idx] += 1
  }
  return floors.map(p => p / 100)
}
