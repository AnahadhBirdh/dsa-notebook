// Method 2: measurement (docs/COMPLEXITY.md, "the check"). Runs the code at growing sizes and fits
// the counted work (loop bodies + calls + library cost model) and the peak auxiliary memory (bytes)
// against the candidate growth curves.
//
//   sizes       N = 8, 16, 32, … doubling while a run stays under 2,000,000 counted steps
//               (at least 6 sizes; otherwise N = 1 … 24, for fast-growing code)
//   candidates  1, log N, (log N)², ∛N, √N, N, N log N, N√N, N², N² log N, N³, 2^N, 4^N, N!
//   fit         work / f(N) on the 4 largest sizes; smallest coefficient of variation (CV) wins,
//               accepted only if CV < 0.10 AND the runner-up's CV is at least 2× larger
//   arrays      (v2) array parameters get N values from the `inputs` generators (random, sorted,
//               reverse, equal; "missing" for a search key that is not in the array); every
//               combination runs and the LARGEST work at each size is used: the measured worst case.
//               A 2D parameter m[][100] gets N rows. Sizes stop growing at an error after the first
//               size (e.g. "array too big", or an index past a fixed size), then fill in smaller sizes.
//   several size parameters (N, M): each grows while the others stay fixed; then both grow together
//               to tell "add" (independent loops: N + M) from "multiply" (nested: N × M)

import type { FunctionDecl, Program } from '../playground/ast';
import { PlaygroundError } from '../playground/errors';
import { defaultArg, run, type ArgInput } from '../playground/interpreter';
import { add, cxEqual, evalCx, expOf, formatCx, logOf, mono, mul, ONE, power, type Cx } from './cx';
import { allExprsIn, exprTree, fixedArrayRisks, sizeRoles, stmtsOf } from './roles';

export const STEP_CAP = 2_000_000;
export const MIN_SIZES = 6;
export const ACCEPT_CV = 0.1;
export const CLEAR_WINNER = 2;
/** int parameters must stay below 2^31. */
const MAX_N = 2 ** 30;
/** With array inputs, N values are generated per run: keep them reasonable. */
const MAX_ARRAY_N = 2 ** 17;

/** Generators for a size-N input (docs/COMPLEXITY.md, "Inputs"). */
export type Generator = 'random' | 'sorted' | 'reverse' | 'equal' | 'distinct' | 'missing' | 'present';

/** Deterministic "random" values in [1, 1000] (the same every run, so the measurement repeats). */
function randomValues(n: number, seed: number): number[] {
  let x = (seed * 2654435761 + 12345) >>> 0;
  const out: number[] = new Array(n);
  for (let k = 0; k < n; k++) {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    out[k] = 1 + (x % 1000);
  }
  return out;
}

export function generateArray(gen: string, n: number): number[] {
  switch (gen) {
    case 'sorted':
      return Array.from({ length: n }, (_, k) => k + 1);
    case 'reverse':
      return Array.from({ length: n }, (_, k) => n - k);
    case 'equal':
      return new Array<number>(n).fill(7);
    case 'distinct': {
      // 1 … n, shuffled the same way every run
      const out = Array.from({ length: n }, (_, k) => k + 1);
      const r = randomValues(n, n + 3);
      for (let k = n - 1; k > 0; k--) {
        const j = (r[k] as number) % (k + 1);
        [out[k], out[j]] = [out[j] as number, out[k] as number];
      }
      return out;
    }
    default:
      return randomValues(n, n);
  }
}

/** A single data value (a search key): "missing" is never in a generated array (they hold 1 … 1000 / 1 … N);
 * "present" is the middle element of the first array. */
export function generateValue(gen: string, n: number, array: readonly number[] | null = null): number {
  if (gen === 'missing') return 0;
  if (gen === 'present' && array && array.length > 0) return array[Math.floor(array.length / 2)] as number;
  return randomValues(1, n + 7)[0] as number;
}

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

/** The letter shown for a size parameter: its name, with n → N and m → M (functions without arrays). */
export function sizeLetter(name: string): string {
  return name === 'n' || name === 'm' ? name.toUpperCase() : name;
}

/** The letter of a size parameter of a function, by its role (docs/COMPLEXITY.md: arrays → N, M). */
export function letterOf(program: Program, entry: string, param: string): string {
  const fn = program.functions.find((f) => f.name === entry);
  return (fn && sizeRoles(fn).letters.get(param)) ?? sizeLetter(param);
}

/** Default generators by role: binary-search code gets sorted arrays; code that can stop early or tests
 * the data gets every kind of array (the worst case is the largest work); a search key is missing or present. */
function defaultGenerators(fn: FunctionDecl): { arrays: string[]; keys: string[] } {
  const exprs = allExprsIn(fn.body);
  const halves = exprs.some((e) => e.kind === 'binary' && ((e.op === '/' && e.right.kind === 'num' && e.right.value === 2) || (e.op === '>>' && e.right.kind === 'num' && e.right.value === 1)) && exprTree(e).filter((x) => x.kind === 'var').length >= 2);
  const indexByMid = halves && exprs.some((e) => e.kind === 'index' && e.index.kind === 'var');
  if (indexByMid && (sizeRoles(fn).range || [...stmtsOf(fn.body)].some((s) => s.kind === 'while'))) return { arrays: ['sorted'], keys: ['missing', 'present'] };
  const loops = [...stmtsOf(fn.body)].filter((s) => s.kind === 'for' || s.kind === 'while' || s.kind === 'dowhile');
  const early = loops.some((l) => [...stmtsOf(l)].some((x) => x !== l && (x.kind === 'break' || x.kind === 'return')));
  const dataCond = loops.some((l) => (l.kind === 'for' ? (l.cond ? exprTree(l.cond) : []) : exprTree(l.cond)).some((e) => e.kind === 'index'));
  // v4: a set / map holds as many keys as there are DIFFERENT values: distinct values make it biggest
  const containers = [...stmtsOf(fn.body)].some((s) => s.kind === 'decl' && (s.stl !== undefined || s.auto === true)) || fn.params.some((p) => p.stl && !p.ref);
  const early2 = early || [...stmtsOf(fn.body)].some((x) => x.kind === 'foreach' && [...stmtsOf(x.body)].some((y) => y.kind === 'break' || y.kind === 'return'));
  if (early2 || dataCond) return { arrays: ['random', 'sorted', 'reverse', 'equal', 'distinct'], keys: ['missing', 'present'] };
  return { arrays: containers ? ['random', 'distinct'] : ['random'], keys: ['missing', 'present'] };
}

function candidates(v: string): { name: string; cx: Cx }[] {
  const list: Cx[] = [
    ONE,
    logOf(v),
    logOf(v, 2),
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
function grow(runOnce: Runner, base: Record<string, string>, param: string, maxN = MAX_N, capped = false): { samples: Sample[]; small: boolean } | { error: PlaygroundError } {
  const at = (n: number) => runOnce({ ...base, [param]: String(n) }, STEP_CAP);
  const samples: Sample[] = [];
  // a fixed-size array's capacity: 8, 16, 32, 64, then the largest size that fits
  const sizes: number[] = [];
  for (let n = 8; n <= maxN; n *= 2) sizes.push(n);
  if (capped && (sizes.at(-1) ?? 0) < maxN) sizes.push(maxN);
  for (const n of sizes) {
    const r = at(n);
    if ('error' in r) {
      // an error at a bigger size (an array too big, an index past a fixed size like m[][100]):
      // keep the sizes that worked and fill in between them
      if (samples.length > 0 && r.error.kind === 'runtime') {
        const top = (samples.at(-1) as Sample).n;
        if (samples.length >= MIN_SIZES) break;
        const step = Math.max(1, Math.floor(top / 16));
        const filled: Sample[] = [];
        for (let m = Math.max(1, top - step * 11); m <= top; m += step) {
          const x = at(m);
          if ('error' in x) return { error: x.error };
          filled.push({ n: m, work: x.work, bytes: x.bytes });
        }
        return { samples: filled, small: false };
      }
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
  if (samples.length >= MIN_SIZES || (capped && samples.length >= 4)) return { samples, small: false };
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

/** The size inputs of the function, by role (docs/COMPLEXITY.md): array lengths, loop bounds, the end of a range. */
export function sizeParams(program: Program, entry: string, inputs: Record<string, string[]> = {}): string[] {
  const fn = program.functions.find((f) => f.name === entry);
  if (!fn) return [];
  const roles = sizeRoles(fn);
  // a vector's own length stays a size even when its values come from generators (inputs)
  return roles.sizes.filter((p) => roles.containers.has(p) || !(p in inputs));
}

/** Every combination of the generators (e.g. arr: random/sorted × k: missing). */
function combinations(lists: [string, string[]][]): Record<string, string>[] {
  return lists.reduce<Record<string, string>[]>((acc, [name, gens]) => acc.flatMap((c) => gens.map((g) => ({ ...c, [name]: g }))), [{}]);
}

export function measure(program: Program, entry: string, args: Record<string, string> = {}, inputs: Record<string, string[]> = {}): Measurement {
  const fn = program.functions.find((f) => f.name === entry);
  const params = fn?.params ?? [];
  const roles = fn ? sizeRoles(fn) : null;
  // sizes start at 10 whatever they are called (a renamed n_v too), values at their usual default
  const base: Record<string, string> = Object.fromEntries(params.filter((p) => !p.dims && !p.stl).map((p) => [p.name, args[p.name] ?? String(roles?.sizes.includes(p.name) ? 10 : defaultArg(p.name))]));
  // a container whose own length is a size (vector<int>& nums): it grows like an int size
  for (const c of roles?.containers ?? []) {
    base[c] = '10';
    if (roles?.sizes.includes(`${c}#cols`)) base[`${c}#cols`] = '10';
  }
  if (roles?.range) base[roles.range.lo] = '0';
  const sizes = sizeParams(program, entry, inputs);
  const arrays = params.filter((p) => p.dims);
  const gens = fn ? defaultGenerators(fn) : { arrays: ['random'], keys: ['missing'] };
  // a search key (compared with the array's values): its generators; other values keep their value
  const keyNames = new Set(roles ? roles.values.filter((v) => fn !== undefined && isKey(fn, v)) : []);
  const dataScalars = params.filter((p) => !p.dims && (p.name in inputs || (arrays.length > 0 && keyNames.has(p.name))));
  // a set / map grows with the number of DIFFERENT values: distinct values are always tried too (v4)
  const withDistinct = (list: string[]) => (gens.arrays.includes('distinct') && !list.includes('distinct') ? [...list, 'distinct'] : list);
  const combos = combinations([
    ...arrays.map((p): [string, string[]] => [p.name, inputs[p.name]?.length ? withDistinct(inputs[p.name] as string[]) : gens.arrays]),
    ...dataScalars.map((p): [string, string[]] => [p.name, inputs[p.name]?.length ? (inputs[p.name] as string[]) : gens.keys]),
  ]);
  const runOnce: Runner = (a, cap) => {
    let work = 0;
    let bytes = 0;
    for (const combo of combos) {
      // every array holds as many values as all the sizes together (+1: a range's last index hi);
      // a vector whose own length is a size holds exactly that many
      const total = sizes.filter((s) => !roles?.containers.has(s) && !s.endsWith('#cols')).reduce((sum, s) => sum + Number(a[s] ?? 0), 0);
      const n0 = sizes.length ? total + 1 : 10;
      const full: Record<string, ArgInput> = { ...a };
      // a parameter that is at most a size (k ≤ n): half of it
      for (const [p, owner] of roles?.bounded ?? []) full[p] = String(Math.floor(Number(a[owner] ?? 0) / 2));
      let first: number[] | null = null;
      for (const p of arrays) {
        const gen = combo[p.name] ?? 'random';
        const own = roles?.containers.has(p.name) ?? false;
        const n = own ? Number(a[p.name] ?? 10) : n0;
        if ((p.dims?.length ?? 1) === 2) {
          const second = p.dims?.[1];
          const cols = second && second.kind === 'num' ? second.value : own && a[`${p.name}#cols`] !== undefined ? Number(a[`${p.name}#cols`]) : n;
          full[p.name] = Array.from({ length: n }, (_, r) => generateArray(gen, cols).map((x) => x + r));
        } else if (p.stl?.k === 'vector' && typeof p.stl.of === 'object' && p.stl.of.k === 'pair') {
          // intervals / pairs: [x, x + something]
          const xs = generateArray(gen, n);
          const ys = generateArray('random', n);
          full[p.name] = xs.map((x, k) => [x, x + ((ys[k] as number) % 50)]);
        } else {
          const values = generateArray(gen, n);
          first ??= values;
          full[p.name] = values;
        }
      }
      // a row length (g#cols) is not an argument
      for (const k of Object.keys(full)) if (k.includes('#')) delete full[k];
      for (const p of dataScalars) full[p.name] = generateValue(combo[p.name] ?? 'random', first?.length ?? n0, first);
      const r = run(program, { entry, args: full, maxWork: cap });
      if (r.error) return { error: r.error };
      work = Math.max(work, r.work);
      bytes = Math.max(bytes, r.peakBytes);
    }
    return { work, bytes };
  };
  // a fixed-size local array (int temp[100]) that a growing index fills: the code only works while
  // all the values fit, so the sizes stop there (Σ sizes + 1 values ≤ its capacity)
  const risks = fn ? fixedArrayRisks(program, entry) : [];
  const capacity = risks.length ? Math.min(...risks.map((r) => r.size)) : null;
  const maxN = capacity !== null ? Math.max(1, capacity - 1) : arrays.length ? MAX_ARRAY_N : MAX_N;
  const capped = capacity !== null;

  const measured: ParamMeasurement[] = [];
  for (const param of sizes) {
    const g = grow(runOnce, base, param, maxN, capped);
    if ('error' in g) return { kind: 'error', error: g.error, params: measured };
    const letter = roles?.letters.get(param) ?? sizeLetter(param);
    measured.push({ param, letter, samples: g.samples, small: g.small, time: fit(g.samples, 'work', letter), space: fit(g.samples, 'bytes', letter) });
  }
  if (measured.length === 0) {
    // No size parameter: the work can't grow. Run once (too much work: once more without the cap,
    // so an infinite loop is named as one).
    let r = runOnce(base, STEP_CAP);
    if ('error' in r && r.error.kind === 'limit') r = runOnce(base, Infinity);
    if ('error' in r) return { kind: 'error', error: r.error, params: measured };
    return { kind: 'ok', params: measured, time: { cx: ONE, ranking: [], constant: r.work }, space: { cx: ONE, ranking: [], constant: r.bytes }, joint: null };
  }

  const combineFits = (pick: (p: ParamMeasurement) => Fit, key: 'work' | 'bytes', joint: Sample[] | null): Fit => {
    const fits = measured.map(pick);
    if (fits.some((f) => f.cx === null)) return { cx: null, ranking: [], constant: NaN };
    const growing = measured.filter((_, k) => (fits[k] as Fit).cx?.some((m) => Object.keys(m.pow).length + Object.keys(m.log).length + Object.keys(m.exp).length + m.fact.length > 0));
    if (growing.length <= 1) {
      const only = growing[0];
      // Growing them together must tell the same story: when each size alone looks constant but
      // together the work grows (a loop bounded by both, `i<=a && i<=b`, with the other one small),
      // a single-size answer would be wrong: inconclusive instead.
      if (joint && measured.length > 1) {
        const together = fit(joint, key, '__t');
        const expected = only ? asJointOne(pick(only).cx as Cx, only.letter) : ONE;
        if (!together.cx || !cxEqual(together.cx, expected)) return { cx: null, ranking: together.ranking, constant: NaN };
      }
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
  if (measured.length > 1) {
    const together = '__all';
    const runTogether: Runner = (a, cap) => runOnce(Object.fromEntries(Object.entries({ ...base }).map(([k, v]) => [k, measured.some((p) => p.param === k) ? (a[together] as string) : v])), cap);
    const g = grow(runTogether, base, together);
    joint = 'error' in g ? null : g.samples;
  }
  return {
    kind: 'ok',
    params: measured,
    time: combineFits((p) => p.time, 'work', joint),
    space: combineFits((p) => p.space, 'bytes', joint),
    joint,
  };
}

const asJointOne = (cx: Cx, letter: string) => renameVar(cx, letter, '__t');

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

/** A value compared with the array's cells (`arr[mid] == target`): a search key. */
function isKey(fn: FunctionDecl, name: string): boolean {
  return allExprsIn(fn.body).some(
    (e) =>
      e.kind === 'binary' &&
      ['==', '!=', '<', '<=', '>', '>='].includes(e.op) &&
      ((e.left.kind === 'var' && e.left.name === name && exprTree(e.right).some((x) => x.kind === 'index')) ||
        (e.right.kind === 'var' && e.right.name === name && exprTree(e.left).some((x) => x.kind === 'index'))),
  );
}
