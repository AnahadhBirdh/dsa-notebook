// "Estimate complexity" (docs/PLAYGROUND.md): run the function while N doubles, count the work
// (loop-body runs + calls), and find the growth curve that fits best. An ESTIMATE, not a proof.
//
//   sizes      N = 8, 16, 32, … while a run stays under 2,000,000 counted steps and the whole
//              estimate under 2 seconds (at least 5 sizes; else try N = 1…20 for exponential code)
//   candidates O(1), O(log N), O(√N), O(N), O(N log N), O(N²), O(N³), O(2^N)
//   fit        for each candidate f: work(N) / f(N) on the 4 largest sizes; the candidate whose
//              ratios vary least (coefficient of variation) wins, if that variation is < 0.15
//   predict    time for N = 10^9 and 10^18 at 10^8 iterations per second (Class 1's rule)

import type { Program } from './ast';
import { PlaygroundError } from './errors';
import { run } from './interpreter';
import { parseProgram } from './parser';

export const STEP_CAP = 2_000_000;
export const TIME_BUDGET_MS = 2000;
export const MIN_SIZES = 5;
export const ACCEPT_CV = 0.15;
export const ITERATIONS_PER_SECOND = 1e8;
const MAX_N = 2 ** 30;

export interface Candidate {
  name: string;
  f: (n: number) => number;
  /** "when N doubles, the work grows about …×" */
  growth: (n: number) => string;
}

const doubling = (f: (n: number) => number) => (n: number) => `${(f(2 * n) / f(n)).toFixed(2).replace(/\.?0+$/, '')}×`;

export const CANDIDATES: Candidate[] = [
  { name: 'O(1)', f: () => 1, growth: () => '1× (it stays the same)' },
  { name: 'O(log N)', f: (n) => Math.log2(n), growth: doubling(Math.log2) },
  { name: 'O(√N)', f: Math.sqrt, growth: doubling(Math.sqrt) },
  { name: 'O(N)', f: (n) => n, growth: () => '2×' },
  { name: 'O(N log N)', f: (n) => n * Math.log2(n), growth: doubling((n) => n * Math.log2(n)) },
  { name: 'O(N²)', f: (n) => n * n, growth: () => '4×' },
  { name: 'O(N³)', f: (n) => n * n * n, growth: () => '8×' },
  { name: 'O(2^N)', f: (n) => 2 ** n, growth: () => 'a lot (it doubles every time N grows by 1)' },
];

export interface Sample {
  n: number;
  work: number;
}

export interface Fit {
  name: string;
  cv: number;
  /** The average work / f(N): the constant in front. */
  constant: number;
}

export interface Prediction {
  n: string;
  seconds: number;
  text: string;
}

export type Estimate =
  | { kind: 'ok'; samples: Sample[]; best: Fit; fits: Fit[]; growth: string; predictions: Prediction[]; verdict: string }
  | { kind: 'irregular'; samples: Sample[]; fits: Fit[]; verdict: string }
  | { kind: 'too-slow'; samples: Sample[]; verdict: string }
  | { kind: 'error'; samples: Sample[]; error: PlaygroundError; verdict: string };

/** Runs the code for one N. `cap`: stop after this much work (a "limit" error). */
export type Measure = (n: number, cap: number) => { work: number } | { error: PlaygroundError };

export const NOTE = 'Estimated by running your code, not a proof.';

export function fitCandidates(samples: readonly Sample[]): Fit[] {
  const last = samples.slice(-4);
  return CANDIDATES.map((c) => {
    const ratios = last.map((s) => s.work / c.f(s.n));
    if (ratios.some((r) => !Number.isFinite(r))) return { name: c.name, cv: Infinity, constant: NaN };
    const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length;
    const sd = Math.sqrt(ratios.reduce((a, r) => a + (r - mean) ** 2, 0) / ratios.length);
    return { name: c.name, cv: mean === 0 ? Infinity : sd / mean, constant: mean };
  });
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds > 1e20) return 'far longer than the age of the universe';
  if (seconds < 0.001) return 'less than a millisecond';
  if (seconds < 1) return `about ${Math.round(seconds * 1000)} ms`;
  if (seconds < 60) return `about ${Math.round(seconds)} sec`;
  if (seconds < 3600) return `about ${Math.round(seconds / 60)} min`;
  if (seconds < 86400) return `about ${Math.round(seconds / 3600)} hours`;
  const days = seconds / 86400;
  if (days < 365) return `about ${Math.round(days)} days`;
  const years = days / 365;
  if (years < 1e6) return `about ${Math.round(years).toLocaleString('en-US')} years`;
  return `about 10^${Math.round(Math.log10(years))} years`;
}

function predictions(best: Fit): Prediction[] {
  const f = (CANDIDATES.find((c) => c.name === best.name) as Candidate).f;
  return [
    { n: '10^9', N: 1e9 },
    { n: '10^18', N: 1e18 },
  ].map(({ n, N }) => {
    const seconds = (best.constant * f(N)) / ITERATIONS_PER_SECOND;
    return { n, seconds, text: `N = ${n}: ${formatDuration(seconds)}` };
  });
}

export function estimateComplexity(measure: Measure, now: () => number = () => performance.now()): Estimate {
  const started = now();
  const samples: Sample[] = [];
  for (let n = 8; n <= MAX_N; n *= 2) {
    if (now() - started > TIME_BUDGET_MS) break;
    const r = measure(n, STEP_CAP);
    if ('error' in r) {
      if (r.error.kind !== 'limit') return { kind: 'error', samples, error: r.error, verdict: r.error.message };
      if (samples.length === 0) {
        // Too much work already at N = 8: run it once without the cap, so an infinite loop is named.
        const full = measure(n, Infinity);
        if ('error' in full) return { kind: 'error', samples, error: full.error, verdict: full.error.message };
      }
      break;
    }
    samples.push({ n, work: r.work });
  }

  let series = samples;
  if (series.length < MIN_SIZES) {
    // Fast-growing code: try small N one by one (for O(2^N)).
    const small: Sample[] = [];
    for (let n = 1; n <= 20; n++) {
      if (now() - started > TIME_BUDGET_MS) break;
      const r = measure(n, STEP_CAP);
      if ('error' in r) break;
      small.push({ n, work: r.work });
    }
    if (small.length < MIN_SIZES) {
      return { kind: 'too-slow', samples: series, verdict: 'Too slow to measure: likely exponential or worse.' };
    }
    series = small;
  }

  const fits = fitCandidates(series);
  const best = fits.reduce((a, b) => (b.cv < a.cv ? b : a));
  if (!(best.cv < ACCEPT_CV)) {
    return { kind: 'irregular', samples: series, fits, verdict: "Couldn't tell: the growth looks irregular." };
  }
  const candidate = CANDIDATES.find((c) => c.name === best.name) as Candidate;
  const largest = (series[series.length - 1] as Sample).n;
  const growth = candidate.growth(largest);
  return {
    kind: 'ok',
    samples: series,
    best,
    fits,
    growth,
    predictions: predictions(best),
    verdict: `≈ ${best.name}: when N doubles, the work grows about ${growth}`,
  };
}

/** The first whole-number parameter: the one that grows. */
export function growingParam(program: Program, entry: string): string | null {
  const fn = program.functions.find((f) => f.name === entry);
  return fn?.params.find((p) => p.type === 'int' || p.type === 'll')?.name ?? null;
}

/** Estimates the complexity of `entry` in some source code (other parameters keep `args`). */
export function estimateSource(source: string | Program, entry?: string, args: Record<string, number | string> = {}): Estimate {
  let program: Program;
  try {
    program = typeof source === 'string' ? parseProgram(source) : source;
  } catch (e) {
    if (e instanceof PlaygroundError) return { kind: 'error', samples: [], error: e, verdict: e.message };
    throw e;
  }
  const name = entry ?? program.functions.find((f) => f.name !== 'main')?.name ?? program.functions[0]?.name;
  const param = name ? growingParam(program, name) : null;
  if (!name || !param) {
    const error = new PlaygroundError('type', 'To estimate the complexity, the function needs a whole-number parameter (like int N).', 0);
    return { kind: 'error', samples: [], error, verdict: error.message };
  }
  return estimateComplexity((n, cap) => {
    const r = run(program, { entry: name, args: { ...args, [param]: n }, maxWork: cap });
    return r.error ? { error: r.error } : { work: r.work };
  });
}
