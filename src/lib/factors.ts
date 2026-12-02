// The maths behind the computed diagrams (factor-scan, factor-pairs, algo-race).
// Values are CALCULATED here with real code (n % i), never typed in (CLAUDE.md, "Animated
// diagrams"), and unit-tested against the notes' examples in factors.test.ts.
//
// bruteScan / pairsScan simulate the two codes from the notes step by step:
//
//   countfactor (brute)                    countFactorsOpt (pairs)
//   c = 0                      ← init      c = 0                         ← init
//   for (i = 1; i <= N; i++)   ← start     for (i = 1; i*i <= N; i++)    ← start (i = 1)
//                              ← loop                                    ← loop (test true)
//                              ← update                                  ← update (i++)
//                              ← stop                                    ← stop (test false)
//     if (N % i == 0)          ← check       if (N % i == 0)             ← check
//       c++                    ← count         if (i == N/i) c = c+1     ← countOne
//   return c                   ← return        else c = c+2              ← countTwo
//                                           return c                     ← return
//
// Every scan step records which of those parts just ran (its `phase`): ONE code event per step
// (the Sync rule: `i++` and the loop test are separate steps). The diagram turns the phase into
// the code line to highlight (codeSync, see scanCodeLine).

import type { FactorScanDiagram } from '../types/lesson';

/** All factors of n, in increasing order. */
export function factors(n: number): number[] {
  const small: number[] = [];
  const large: number[] = [];
  for (let i = 1; i * i <= n; i++) {
    if (n % i === 0) {
      small.push(i);
      if (i !== n / i) large.unshift(n / i);
    }
  }
  return [...small, ...large];
}

/** The factor pairs (i, n/i) with i ≤ n/i, i increasing. A square's middle factor pairs with itself. */
export function factorPairs(n: number): [number, number][] {
  return factors(n)
    .filter((i) => i * i <= n)
    .map((i) => [i, n / i]);
}

export type ScanPhase = 'init' | 'start' | 'loop' | 'check' | 'count' | 'countOne' | 'countTwo' | 'update' | 'stop' | 'return';

export interface ScanStep {
  phase: ScanPhase;
  /** Where the pointer is (null before the loop starts). */
  i: number | null;
  /** n % i, once it has been checked in this iteration. */
  remainder: number | null;
  /** i * i (pairs mode), shown as "i*i = … ≤ n". */
  square: number | null;
  /** n / i when i is a factor (pairs mode). */
  partner: number | null;
  c: number;
  /** How many times the loop body has run so far. */
  iterations: number;
  /** The cells lit green so far. */
  lit: number[];
}

export interface Scan {
  n: number;
  mode: 'brute' | 'pairs';
  steps: ScanStep[];
  c: number;
  iterations: number;
}

/** countfactor: try every i from 1 to n. */
export function bruteScan(n: number): Scan {
  const steps: ScanStep[] = [];
  let c = 0;
  let iterations = 0;
  const lit: number[] = [];
  const push = (phase: ScanPhase, i: number | null, remainder: number | null) =>
    steps.push({ phase, i, remainder, square: null, partner: null, c, iterations, lit: [...lit] });

  push('init', null, null);
  push('start', 1, null); // int i = 1
  for (let i = 1; i <= n; i++) {
    iterations++;
    push('loop', i, null); // i <= n is true
    const remainder = n % i;
    push('check', i, remainder);
    if (remainder === 0) {
      c++;
      lit.push(i);
      push('count', i, remainder);
    }
    push('update', i + 1, null); // i++
  }
  push('stop', n + 1, null); // i <= n is false (i = n + 1), the loop ends
  push('return', null, null);
  return { n, mode: 'brute', steps, c, iterations };
}

/** countFactorsOpt: i from 1 while i*i <= n; each factor i brings its partner n/i. */
export function pairsScan(n: number): Scan {
  const steps: ScanStep[] = [];
  let c = 0;
  let iterations = 0;
  const lit: number[] = [];
  const push = (phase: ScanPhase, i: number | null, remainder: number | null, partner: number | null) =>
    steps.push({ phase, i, remainder, square: i === null ? null : i * i, partner, c, iterations, lit: [...lit] });

  push('init', null, null, null);
  push('start', 1, null, null); // int i = 1
  let i = 1;
  for (; i * i <= n; i++) {
    iterations++;
    push('loop', i, null, null); // i*i <= n is true
    const remainder = n % i;
    push('check', i, remainder, null);
    if (remainder === 0) {
      const partner = n / i;
      if (i === partner) {
        c += 1;
        lit.push(i);
        push('countOne', i, remainder, partner);
      } else {
        c += 2;
        lit.push(i, partner);
        push('countTwo', i, remainder, partner);
      }
    }
    push('update', i + 1, null, null); // i++
  }
  push('stop', i, null, null); // i*i <= n is false: the loop ends
  push('return', null, null, null);
  return { n, mode: 'pairs', steps, c, iterations };
}

/**
 * Groups the scan's steps into frames for the view WITHOUT code: [init], then one group per
 * loop round (loop, check, count…), then [stop, return]. Each group is a list of step indexes;
 * the frame shows the group's last step and its narration joins the steps' sentences.
 * Without code there is no line to follow, so "i starts at 1" and "i++" are left out there.
 */
export function roundGroups(scan: Scan): number[][] {
  const groups: number[][] = [];
  scan.steps.forEach((step, index) => {
    if (step.phase === 'start' || step.phase === 'update') return;
    const last = groups[groups.length - 1];
    const lastStep = last ? scan.steps[last[0] ?? 0] : undefined;
    const sameRound =
      lastStep !== undefined &&
      ((step.phase !== 'loop' && step.phase !== 'stop' && step.phase !== 'init' && lastStep.phase !== 'init' && lastStep.phase !== 'stop') ||
        (step.phase === 'return' && lastStep.phase === 'stop'));
    if (last && sameRound) last.push(index);
    else groups.push([index]);
  });
  return groups;
}

/** One frame per loop round (the last step of each group of roundGroups). */
export function iterationFrames(scan: Scan): ScanStep[] {
  return roundGroups(scan).map((group) => scan.steps[group[group.length - 1] ?? 0] as ScanStep);
}

/** Number of factors of 10^k: 10^k = 2^k × 5^k, so (k+1)·(k+1) factors. Exact for any k. */
export function countFactorsOfPowerOfTen(k: number): number {
  return (k + 1) * (k + 1);
}

/** Loop runs of each code for N = 10^k: brute N, pairs ⌊√N⌋. */
export function iterationsForPowerOfTen(k: number): { brute: number; pairs: number } {
  return { brute: 10 ** k, pairs: Math.floor(Math.sqrt(10 ** k)) };
}

/** "Online servers: 10^8 iterations / sec" (notes, Class 1 page 4). */
export const ITERATIONS_PER_SECOND = 1e8;

/** The pairs code's answer, without recording steps (fast; for checking big N). */
export function countFactors(n: number): number {
  let c = 0;
  for (let i = 1; i * i <= n; i++) {
    if (n % i === 0) c += i === n / i ? 1 : 2;
  }
  return c;
}

export interface FoundPair {
  i: number;
  partner: number;
  /** 0-based order in which the pair was found (also picks its colour). */
  index: number;
}

/**
 * The pairs (i, n/i) found so far in a pairs-mode step, in the order they were found.
 * pairsScan lights i then n/i, so the lit factors with i·i ≤ n are the pairs' small sides.
 */
export function pairsFound(step: ScanStep, n: number): FoundPair[] {
  return step.lit.filter((k) => k * k <= n).map((i, index) => ({ i, partner: n / i, index }));
}

/**
 * The code line for a scan step (codeSync): init → init; start / loop / update / stop → the loop
 * line (the for line holds `int i = 1`, the test and `i++`); check → check; count / countOne /
 * countTwo → their lines; return → return.
 */
export function scanCodeLine(step: ScanStep, sync: FactorScanDiagram['codeSync']): number | null {
  if (!sync) return null;
  const key = step.phase === 'start' || step.phase === 'update' || step.phase === 'stop' ? 'loop' : step.phase;
  return sync[key] ?? null;
}
