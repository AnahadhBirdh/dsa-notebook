// `tray` (docs/UI_V2.md section 7): "Will it fit in one second?" A tray of 10 × 10 places = 10⁸
// iterations = 1 second; each cube = 10⁶ iterations.
//   params  n, cases: { label, expr }[] (math expressions in N)
//   state   iterations = expr(n); cubes = clamp(round(iterations / 10⁶), 1, 100);
//           trays = iterations / 10⁸; layers = trays > 1 ? 4 : 1; seconds = iterations / 10⁸;
//           fill = trays × 100 %; verdict by the `machine` rule (< 0.5 s works, ≤ 1 s might fail
//           or pass, > 1 s TLE)
//   display iterations: an exact power of ten as 10ⁿ, else 3 significant digits "m × 10ⁿ";
//           fill: one decimal below 10%, else a whole number with separators ("10,000% full");
//           seconds and trays: 2 significant digits ("0.001", "0.017", "0.32", "100"); trays ≥ 1 whole

import { evaluate, superscript } from '../../lib/mathExpr';
import { verdictFor } from '../machine/machine';
import type { KindSpec, SceneState } from '../types';

export const PER_TRAY = 1e8;
export const PER_CUBE = 1e6;
export const PLACES = 100;

export interface TrayCase {
  label: string;
  expr: string;
}

/** 10⁵, 1.66 × 10⁶, 3.16 × 10⁷, 10¹⁰ */
export function formatIterations(x: number): string {
  if (x <= 0) return '0';
  let e = Math.floor(Math.log10(x));
  if (10 ** e === x) return `10${superscript(String(e))}`;
  let m = Number((x / 10 ** e).toPrecision(3));
  if (m >= 10) {
    m /= 10;
    e += 1;
  }
  if (e === 0) return String(m);
  return `${m} × 10${superscript(String(e))}`;
}

/** 2 significant digits: 0.001, 0.017, 0.32, 1.5, 100 (≥ 10: a whole number with separators) */
export function formatTwoDigits(x: number): string {
  if (x >= 10) return Math.round(x).toLocaleString('en-US');
  return String(Number(x.toPrecision(2)));
}

/** "0.1% full", "1.7% full", "32% full", "10,000% full" */
export function formatFill(percent: number): string {
  const text = percent < 10 ? String(Number(percent.toFixed(1))) : Math.round(percent).toLocaleString('en-US');
  return `${text}% full`;
}

/** One case at N: everything the tray shows. */
export function trayCase(c: TrayCase, n: number) {
  const iterations = evaluate(c.expr, n);
  const trays = iterations / PER_TRAY;
  const seconds = iterations / PER_TRAY;
  return {
    label: c.label,
    iterationsValue: iterations,
    iterations: formatIterations(iterations),
    cubes: Math.max(1, Math.min(PLACES, Math.round(iterations / PER_CUBE))),
    fill: formatFill(trays * 100),
    seconds: formatTwoDigits(seconds),
    secondsValue: seconds,
    verdict: verdictFor(seconds, 1),
    trays: trays >= 1 ? Math.round(trays).toLocaleString('en-US') : formatTwoDigits(trays),
    layers: trays > 1 ? 4 : 1,
  };
}

const cases = (p: Record<string, unknown>) => (Array.isArray(p.cases) ? (p.cases as TrayCase[]) : []);

export const tray: KindSpec = {
  kind: 'tray',
  actions: ['load'],
  anchors: ['tray', 'newest', 'stopwatch', 'overflow', 'key'],
  checkParams: (p) => {
    const out: string[] = [];
    if (typeof p.n !== 'number' || p.n <= 0) out.push('`n` is a positive number');
    const cs = cases(p);
    if (cs.length === 0) out.push('`cases` is a list of { label, expr }');
    for (const c of cs) {
      if (typeof c.label !== 'string' || typeof c.expr !== 'string') out.push('every case has a `label` and an `expr`');
      else
        try {
          evaluate(c.expr, 2);
        } catch {
          out.push(`case ${c.label}: \`${c.expr}\` is not a math expression`);
        }
    }
    return out;
  },
  initial: () => ({ case: null, label: null, iterations: null, cubes: 0, fill: null, seconds: null, verdict: null, trays: null, layers: 1 }),
  apply: (s0, beat, p) => {
    const s: SceneState = { ...s0 };
    if (beat.do === 'load') {
      const k = Number((beat.args ?? {}).case ?? 0);
      const c = cases(p)[k];
      if (!c) return s;
      const r = trayCase(c, p.n as number);
      Object.assign(s, { case: k, label: r.label, iterations: r.iterations, cubes: r.cubes, fill: r.fill, seconds: r.seconds, verdict: r.verdict, trays: r.trays, layers: r.layers });
    }
    return s;
  },
};
