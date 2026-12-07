// "Iterations it really ran" on the Playground's Complexity card (docs/PAGES_V2_5.md section 1):
// from the counts at N = 100 and N = 1000, what that growth is called and the estimate at N = 10⁵.
// Constant means NO growth (×1); growing by a fixed step per ×10 in N (count digits: 2, 3, 4) is
// log N, never "constant" (CLAUDE.md: never a confident wrong complexity).

/** "×10 in N → about ×ratio": what that growth is called. */
export function growthName(prev: number, last: number): string {
  const ratio = prev > 0 ? last / prev : last > 0 ? Infinity : 1;
  if (Math.abs(last - prev) <= Math.max(0.5, prev * 0.02)) return 'constant: O(1)';
  if (ratio < 9) return 'slower than N: about log N';
  if (ratio < 11.5) return 'N';
  if (ratio < 20) return 'N log N';
  if (ratio < 160) return 'N²';
  if (ratio < 1600) return 'N³';
  return 'faster than N³';
}

/**
 * The iterations at N = 10⁵ (two more ×10 steps after N = 1000): a slow growth (less than ×2 per
 * ×10, like log N) adds the same step twice; a faster one multiplies by the ratio twice.
 */
export function at1e5(prev: number, last: number): number {
  const ratio = prev > 0 ? last / prev : 1;
  return ratio < 2 ? last + 2 * Math.max(0, last - prev) : last * ratio * ratio;
}
