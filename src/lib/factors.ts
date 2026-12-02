// The maths behind the computed diagrams (factor-scan, factor-pairs, algo-race).
// Values are CALCULATED here with real code (n % i), never typed in (CLAUDE.md, "Animated
// diagrams"), and unit-tested against the notes' examples in factors.test.ts.
//
// bruteScan / pairsScan simulate the two codes from the notes step by step:
//
//   countfactor (brute)                    countFactorsOpt (pairs)
//   c = 0                      ← init      c = 0                         ← init
//   for (i = 1; i <= N; i++)   ← loop      for (i = 1; i*i <= N; i++)    ← loop
//     if (N % i == 0)          ← check       if (N % i == 0)             ← check
//       c++                    ← count         if (i == N/i) c = c+1     ← countOne
//   return c                   ← return        else c = c+2              ← countTwo
//                                           return c                     ← return
//
// Every scan step records which of those parts just ran (its `phase`); the diagram turns the
// phase into the code line to highlight (codeSync).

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

export type ScanPhase = 'init' | 'loop' | 'check' | 'count' | 'countOne' | 'countTwo' | 'stop' | 'return';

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
  for (let i = 1; i <= n; i++) {
    iterations++;
    push('loop', i, null);
    const remainder = n % i;
    push('check', i, remainder);
    if (remainder === 0) {
      c++;
      lit.push(i);
      push('count', i, remainder);
    }
  }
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
  let i = 1;
  for (; i * i <= n; i++) {
    iterations++;
    push('loop', i, null, null);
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
  }
  push('stop', i, null, null); // i*i > n: the loop ends
  push('return', null, null, null);
  return { n, mode: 'pairs', steps, c, iterations };
}

/**
 * One frame per loop iteration (the last step of each i), plus the final frame: the view used
 * when no code is shown. The final frame is the stop (pairs) or return step with the total.
 */
export function iterationFrames(scan: Scan): ScanStep[] {
  const frames: ScanStep[] = [];
  for (const step of scan.steps) {
    if (step.phase === 'init' || step.phase === 'stop' || step.phase === 'return') continue;
    const last = frames[frames.length - 1];
    if (last && last.i === step.i) frames[frames.length - 1] = step;
    else frames.push(step);
  }
  const end = scan.steps.find((s) => s.phase === 'stop') ?? scan.steps[scan.steps.length - 1];
  if (end) frames.push({ ...end, phase: end.phase === 'stop' ? 'stop' : 'return' });
  return frames;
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
