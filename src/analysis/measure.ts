// Method 2: measurement (docs/COMPLEXITY.md, "the check"). Runs the code at growing sizes and fits
// the counted work (loop bodies + calls + library cost model) and the peak auxiliary memory (bytes)
// against the candidate growth curves.
//
//   sizes       N = 8, 16, 32, … doubling while a run stays under 2,000,000 counted steps
//               (at least 6 sizes; otherwise N = 1 … 24, for fast-growing code)
//   candidates  1, log N, ∛N, √N, N, N log N, N√N, N², N² log N, N³, 2^N, 4^N, N!
//   fit         work / f(N) on the 4 largest sizes; smallest coefficient of variation (CV) wins,
//               accepted only if CV < 0.10 AND the runner-up's CV is at least 2× larger
//   several size parameters (N, M): each grows while the others stay fixed; then both grow together
//               to tell "add" (independent loops: N + M) from "multiply" (nested: N × M)

import type { Program } from '../playground/ast';
import { PlaygroundError } from '../playground/errors';
import { defaultArg, run } from '../playground/interpreter';
import { add, evalCx, expOf, formatCx, logOf, mono, mul, ONE, power, type Cx } from './cx';

export const STEP_CAP = 2_000_000;
export const MIN_SIZES = 6;
export const ACCEPT_CV = 0.1;
export const CLEAR_WINNER = 2;
/** int parameters must stay below 2^31. */
const MAX_N = 2 ** 30;

export interface Sample {
  n: number;
  work: number;
  bytes: number;
}

export interface Fit {
  /** The accepted curve, or null ("measurement inconclusive"). */
  cx: Cx | null;
  /** Every candidate's CV, best first (for the explanation). */
  ranking: { name: string; cv: number }[];
  /** work (or bytes) ≈ constant × f(N). */
  constant: number;
}

export interface ParamMeasurement {
  param: string;
  letter: string;
  samples: Sample[];
  time: Fit;
  space: Fit;
  /** The sizes were N = 1 … 24 (fast-growing code). */
  small: boolean;
}

export type Measurement =
  | { kind: 'ok'; params: ParamMeasurement[]; time: Fit; space: Fit; joint: Sample[] | null }
  | { kind: 'error'; error: PlaygroundError; params: ParamMeasurement[] };

/** The letter shown for a size parameter: its name, with n → N and m → M. */
export function sizeLetter(name: string): string {
  return name === 'n' || name === 'm' ? name.toUpperCase() : name;
}

function candidates(v: string): { name: string; cx: Cx }[] {
  const list: Cx[] = [
    ONE,
    logOf(v),
    power(v, 1 / 3),
    power(v, 0.5),
    power(v),
    mul(power(v), logOf(v)),
    power(v, 1.5),
    power(v, 2),
    mul(power(v, 2), logOf(v)),
    power(v, 3),
    expOf(v, 2),
    expOf(v, 4),
    [mono({ fact: [v] })],
  ];
  return list.map((cx) => ({ name: formatCx(cx), cx }));
}

export function fit(samples: readonly Sample[], key: 'work' | 'bytes', v: string, extra: { name: string; cx: Cx }[] = [], only = false): Fit {
  const last = samples.slice(-4);
  if (last.length < 4) return { cx: null, ranking: [], constant: NaN };
  if (last.every((s) => s[key] === 0)) return { cx: ONE, ranking: [{ name: 'O(1)', cv: 0 }], constant: 0 };
  const ranked = [...(only ? [] : candidates(v)), ...extra]
    .map((c) => {
      const ratios = last.map((s) => s[key] / evalCx(c.cx, { [v]: s.n }));
      if (ratios.some((r) => !Number.isFinite(r) || r <= 0)) return { ...c, cv: Infinity, mean: NaN };
      const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length;
      const sd = Math.sqrt(ratios.reduce((a, r) => a + (r - mean) ** 2, 0) / ratios.length);
      return { ...c, cv: sd / mean, mean };
    })
    .sort((a, b) => a.cv - b.cv);
  const best = ranked[0] as (typeof ranked)[number];
  const second = ranked[1];
  const clear = best.cv < ACCEPT_CV && (second === undefined || second.cv >= CLEAR_WINNER * best.cv) && (best.cv > 0 || (second?.cv ?? 1) > 0);
  return { cx: clear ? best.cx : null, ranking: ranked.map((r) => ({ name: r.name, cv: r.cv })), constant: best.mean };
}

type Runner = (args: Record<string, string>, cap: number) => { work: number; bytes: number } | { error: PlaygroundError };

/** Grows one parameter. Stops at the step cap, the recursion limit, or the int limit. */
function grow(runOnce: Runner, base: Record<string, string>, param: string): { samples: Sample[]; small: boolean } | { error: PlaygroundError } {
  const at = (n: number) => runOnce({ ...base, [param]: String(n) }, STEP_CAP);
  const samples: Sample[] = [];
  for (let n = 8; n <= MAX_N; n *= 2) {
    const r = at(n);
    if ('error' in r) {
      if (r.error.kind === 'limit' || r.error.kind === 'recursion') {
        // Already too much work at N = 8: run once without the cap so an infinite loop is named.
        if (samples.length === 0 && r.error.kind === 'limit') {
          const full = runOnce({ ...base, [param]: String(n) }, Infinity);
          if ('error' in full && full.error.kind !== 'limit') return { error: full.error };
        }
        break;
      }
      return { error: r.error };
    }
    samples.push({ n, work: r.work, bytes: r.bytes });
  }
  if (samples.length >= MIN_SIZES) return { samples, small: false };
  // Fast-growing code: every N from 1 to 24.
  const small: Sample[] = [];
  for (let n = 1; n <= 24; n++) {
    const r = at(n);
    if ('error' in r) {
      if (r.error.kind === 'limit' || r.error.kind === 'recursion') break;
      return { error: r.error };
    }
    small.push({ n, work: r.work, bytes: r.bytes });
  }
  return { samples: small.length > samples.length ? small : samples, small: small.length > samples.length };
}

/** The whole-number parameters of the entry function: the sizes that can grow. */
export function sizeParams(program: Program, entry: string): string[] {
  const fn = program.functions.find((f) => f.name === entry);
  return (fn?.params ?? []).filter((p) => p.type === 'int' || p.type === 'll').map((p) => p.name);
}

export function measure(program: Program, entry: string, args: Record<string, string> = {}): Measurement {
  const fn = program.functions.find((f) => f.name === entry);
  const base: Record<string, string> = Object.fromEntries((fn?.params ?? []).map((p) => [p.name, args[p.name] ?? String(defaultArg(p.name))]));
  const runOnce: Runner = (a, cap) => {
    const r = run(program, { entry, args: a, maxWork: cap });
    return r.error ? { error: r.error } : { work: r.work, bytes: r.peakBytes };
  };

  const params: ParamMeasurement[] = [];
  for (const param of sizeParams(program, entry)) {
    const g = grow(runOnce, base, param);
    if ('error' in g) return { kind: 'error', error: g.error, params };
    const letter = sizeLetter(param);
    params.push({ param, letter, samples: g.samples, small: g.small, time: fit(g.samples, 'work', letter), space: fit(g.samples, 'bytes', letter) });
  }
  if (params.length === 0) {
    // No size parameter: the work can't grow. Run once.
    const r = runOnce(base, STEP_CAP);
    if ('error' in r) return { kind: 'error', error: r.error, params };
    return { kind: 'ok', params, time: { cx: ONE, ranking: [], constant: r.work }, space: { cx: ONE, ranking: [], constant: r.bytes }, joint: null };
  }

  const combineFits = (pick: (p: ParamMeasurement) => Fit, key: 'work' | 'bytes', joint: Sample[] | null): Fit => {
    const fits = params.map(pick);
    if (fits.some((f) => f.cx === null)) return { cx: null, ranking: [], constant: NaN };
    const growing = params.filter((_, k) => (fits[k] as Fit).cx?.some((m) => Object.keys(m.pow).length + Object.keys(m.log).length + Object.keys(m.exp).length + m.fact.length > 0));
    if (growing.length <= 1) {
      const only = growing[0];
      return only ? pick(only) : { cx: ONE, ranking: [], constant: (fits[0] as Fit).constant };
    }
    // Two or more growing sizes: does the work add up or multiply? Grow them together and see.
    if (!joint) return { cx: null, ranking: [], constant: NaN };
    const sum = add(...growing.map((p) => pick(p).cx as Cx));
    const product = growing.map((p) => pick(p).cx as Cx).reduce((a, b) => mul(a, b));
    const t = '__t';
    const asJoint = (cx: Cx) => growing.reduce((c, p) => renameVar(c, p.letter, t), cx);
    // Only the two hypotheses compete (a generic curve could tie with one of them).
    const choice = fit(
      joint,
      key,
      t,
      [
        { name: 'sum', cx: asJoint(sum) },
        { name: 'product', cx: asJoint(product) },
      ],
      true,
    );
    const name = choice.ranking[0]?.name;
    const accepted = choice.cx !== null && (name === 'sum' || name === 'product');
    return { cx: accepted ? (name === 'sum' ? sum : product) : null, ranking: choice.ranking, constant: choice.constant };
  };

  // Several growing sizes: one more series with all of them growing together.
  let joint: Sample[] | null = null;
  if (params.length > 1) {
    const together = '__all';
    const runTogether: Runner = (a, cap) => runOnce(Object.fromEntries(Object.entries({ ...base }).map(([k, v]) => [k, params.some((p) => p.param === k) ? (a[together] as string) : v])), cap);
    const g = grow(runTogether, base, together);
    joint = 'error' in g ? null : g.samples;
  }
  return {
    kind: 'ok',
    params,
    time: combineFits((p) => p.time, 'work', joint),
    space: combineFits((p) => p.space, 'bytes', joint),
    joint,
  };
}

function renameVar(cx: Cx, from: string, to: string): Cx {
  return cx.map((m) => {
    const out = mono();
    for (const [v, p] of Object.entries(m.pow)) out.pow[v === from ? to : v] = (out.pow[v === from ? to : v] ?? 0) + p;
    for (const [v, q] of Object.entries(m.log)) out.log[v === from ? to : v] = (out.log[v === from ? to : v] ?? 0) + q;
    for (const [v, b] of Object.entries(m.exp)) out.exp[v === from ? to : v] = (out.exp[v === from ? to : v] ?? 1) * b;
    out.fact = m.fact.map((v) => (v === from ? to : v));
    return out;
  });
}
