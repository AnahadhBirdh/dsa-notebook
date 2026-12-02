// Pair colours for the pairs code (factor-scan pairs mode, algo-race). See PairsFound.tsx.
import type { FoundPair } from '../../lib/factors';

/** Six distinct colours, then they repeat (the number on the badge still tells pairs apart). */
export const PAIR_COLOURS = 6;
export const pairClass = (index: number) => `pair-c${index % PAIR_COLOURS}`;

/** Which pair each lit cell belongs to: cell number → pair. */
export function pairOfCell(pairs: FoundPair[]): Map<number, FoundPair> {
  const map = new Map<number, FoundPair>();
  for (const pair of pairs) {
    map.set(pair.i, pair);
    map.set(pair.partner, pair);
  }
  return map;
}

export function pairLabel(pair: FoundPair): string {
  return pair.i === pair.partner ? `${pair.i} (i == N/i)` : `${pair.i} & ${pair.partner}`;
}
