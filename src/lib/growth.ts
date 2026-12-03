// The maths behind growth-chart, order-ladder and term-share (docs/LESSON_FORMAT.md, Class 5).
// Every number is CALCULATED from the formulas (src/lib/mathExpr.ts), and so is the narration.

import type { GrowthChartDiagram, GrowthFunction, OrderLadderDiagram, TermShareDiagram } from '../types/lesson';
import { digitCount, evaluate, evaluateExact, formatNumber, pretty } from './mathExpr';

// ---------- growth-chart ----------

export function variantFunctions(d: GrowthChartDiagram, variant = 0): GrowthFunction[] {
  return d.variants ? (d.variants[variant]?.functions ?? []) : (d.functions ?? []);
}

const COLOR_WORD: Record<string, string> = { green: 'green', red: 'red', blue: 'blue', purple: 'purple' };
export const DEFAULT_COLORS = ['green', 'red', 'blue'] as const;
export const colorOf = (f: GrowthFunction, k: number) => f.color ?? DEFAULT_COLORS[k % 3] ?? 'blue';

/** x positions on the chart's axis (evenly on a linear or log₁₀ scale). */
export function axisPoints(xMin: number, xMax: number, scale: 'linear' | 'log', count: number): number[] {
  return Array.from({ length: count }, (_, k) => {
    const t = k / (count - 1);
    return scale === 'log' ? 10 ** (Math.log10(xMin) + t * (Math.log10(xMax) - Math.log10(xMin))) : xMin + t * (xMax - xMin);
  });
}

/** Where two curves cross: 4,000 samples on the axis's scale, then bisection at each sign change. */
export function crossings(a: string, b: string, xMin: number, xMax: number, scale: 'linear' | 'log'): number[] {
  const diff = (x: number) => evaluate(a, x) - evaluate(b, x);
  const xs = axisPoints(xMin, xMax, scale, 4000);
  const out: number[] = [];
  for (let k = 1; k < xs.length; k++) {
    let lo = xs[k - 1] as number;
    let hi = xs[k] as number;
    const dl = diff(lo);
    const dh = diff(hi);
    if (dl === 0) {
      out.push(lo);
      continue;
    }
    if (dh === 0) {
      // the crossing is exactly on a sample: counted once (as the next interval's start, or here at the end)
      if (k === xs.length - 1) out.push(hi);
      continue;
    }
    if (Math.sign(dl) === Math.sign(dh) || !Number.isFinite(dl) || !Number.isFinite(dh)) continue;
    for (let it = 0; it < 80; it++) {
      const mid = (lo + hi) / 2;
      if (Math.sign(diff(mid)) === Math.sign(dl)) lo = mid;
      else hi = mid;
    }
    out.push((lo + hi) / 2);
  }
  return out;
}

/** "3,550" (nearest whole number when > 10), else 2 decimals ("1.29"). */
export const crossText = (x: number) => (x > 10 ? formatNumber(Math.round(x)) : x.toFixed(2));

export interface ChartFrame {
  kind: 'curve' | 'cross' | 'nocross' | 'probe' | 'regions';
  say: string;
  /** curve: which function; probe: the N; cross: the x. */
  index?: number;
  x?: number;
}

export function growthFrames(d: GrowthChartDiagram, variant = 0): ChartFrame[] {
  const fs = variantFunctions(d, variant);
  const xMin = d.xMin ?? 1;
  const scale = d.scale ?? 'linear';
  const frames: ChartFrame[] = fs.map((f, k) => ({
    kind: 'curve',
    index: k,
    say: `The ${COLOR_WORD[colorOf(f, k)]} line is **${f.label}**: ${pretty(f.expr)} iterations.`,
  }));
  const [A, B] = fs as [GrowthFunction, GrowthFunction];
  const xs = (d.crossover ?? true) && A && B ? crossings(A.expr, B.expr, xMin, d.xMax, scale) : [];
  if ((d.crossover ?? true) && A && B) {
    if (xs.length === 0) {
      const lower = evaluate(A.expr, d.xMax) < evaluate(B.expr, d.xMax) ? A : B;
      frames.push({ kind: 'nocross', say: `No crossing between N = ${formatNumber(xMin)} and ${formatNumber(d.xMax)}: **${lower.label}** is always lower.` });
    }
    for (const x of xs) {
      frames.push({ kind: 'cross', x, say: `They cross at **N ≈ ${crossText(x)}**: there both do about ${formatNumber(evaluate(A.expr, x))} iterations.` });
    }
  }
  for (const n of d.probes ?? []) {
    const values = fs.map((f) => evaluate(f.expr, n));
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const same = hi > 0 && (hi - lo) / hi < 0.005;
    const winner = fs[values.indexOf(lo)] as GrowthFunction;
    frames.push({
      kind: 'probe',
      x: n,
      say: `At N = **${formatNumber(n)}**: ${fs.map((f, k) => `${f.label} = ${formatNumber(values[k] as number)}`).join(', ')} → ${same ? '**about the same**' : `**${winner.label}** does fewer iterations`}.`,
    });
  }
  if (d.regions && A && B && xs.length > 0) {
    const x = xs[xs.length - 1] as number;
    const left = Math.max(xMin, scale === 'log' ? x / 2 : x - (x - xMin) / 2);
    const fasterLeft = evaluate(A.expr, left) < evaluate(B.expr, left) ? A : B;
    const fasterRight = fasterLeft === A ? B : A;
    frames.push({ kind: 'regions', x, say: `Left of ${crossText(x)}: **${fasterLeft.label}** is faster. Right of ${crossText(x)}: **${fasterRight.label}** is faster.` });
  }
  return frames;
}

// ---------- order-ladder ----------

export interface LadderRow {
  label: string;
  /** Display text: exact when possible ("262,144", "≈ 1.27 × 10⁸⁹ (90 digits)"). */
  text: string;
  /** For comparing and for the bar: log₁₀(value + 1). */
  log: number;
  exact: bigint | null;
}

export function ladderRows(d: OrderLadderDiagram, n = d.n): LadderRow[] {
  return d.terms.map((t) => {
    const exact = evaluateExact(t.expr, n);
    if (exact !== null) {
      const digits = digitCount(exact);
      const log = digits > 15 ? digits - 1 + Math.log10(Number(exact.toString().slice(0, 15)) / 1e14) : Math.log10(Number(exact) + 1);
      return { label: t.label, exact, log, text: digits > 15 ? `${formatNumber(exact)} (${digits} digits)` : formatNumber(exact) };
    }
    const v = evaluate(t.expr, n);
    return { label: t.label, exact: null, log: Math.log10(Math.max(0, v) + 1), text: Number.isInteger(v) ? formatNumber(v) : v.toFixed(2) };
  });
}

/** Indexes k where term k is SMALLER than term k−1 at this N (the claimed order fails there). */
export function outOfOrder(rows: LadderRow[]): number[] {
  const bigger = (a: LadderRow, b: LadderRow) => (a.exact !== null && b.exact !== null ? a.exact > b.exact : a.log > b.log);
  return rows.flatMap((r, k) => (k > 0 && bigger(rows[k - 1] as LadderRow, r) ? [k] : []));
}

export function ladderFrames(d: OrderLadderDiagram): string[] {
  const rows = ladderRows(d);
  const bad = new Set(outOfOrder(rows));
  const says = rows.map((r, k) => {
    if (k === 0) return `${r.label} at N = ${d.n} is **${r.text}**.`;
    const prev = rows[k - 1] as LadderRow;
    return bad.has(k)
      ? `${r.label} = **${r.text}** is **not** bigger than ${prev.label} (${prev.text}): the order holds only for larger N.`
      : `${r.label} = **${r.text}**: bigger than ${prev.label} (${prev.text}).`;
  });
  says.push(`Slowest to fastest: ${rows.map((r) => r.label).join(' < ')}`);
  return says;
}

// ---------- term-share ----------

/** A share in percent: 3 significant digits, trailing zeros dropped (50%, 9.09%, 0.0999%). */
export function shareText(p: number): string {
  if (p === 0) return '0%';
  if (p >= 99.95 && p < 100) return '99.9%';
  return `${Number(p.toPrecision(3))}%`;
}

export function shares(d: TermShareDiagram, n: number): { label: string; value: number; share: number }[] {
  const values = d.terms.map((t) => evaluate(t.expr, n));
  const total = values.reduce((a, b) => a + b, 0);
  return d.terms.map((t, k) => ({ label: t.label, value: values[k] as number, share: total > 0 ? ((values[k] as number) / total) * 100 : 0 }));
}

export function shareSay(d: TermShareDiagram, n: number, last: boolean): string {
  const s = shares(d, n);
  const total = s.reduce((a, b) => a + b.value, 0);
  const lower = s.slice(1);
  const parts = `At N = **${formatNumber(n)}**: ${s.map((x) => `${x.label} = ${formatNumber(x.value)}`).join(', ')}, total ${formatNumber(total)}. ${lower
    .map((x) => `${x.label} is **${shareText(x.share)}** of the total`)
    .join('; ')}.`;
  return last ? `${parts} As N grows, ${lower.map((x) => x.label).join(' and ')} ${lower.length > 1 ? 'shrink' : 'shrinks'} toward 0%.` : parts;
}

export function termShareFrames(d: TermShareDiagram): string[] {
  return d.ns.map((n, k) => shareSay(d, n, k === d.ns.length - 1));
}

// ---------- chart geometry (shared by the component and the tests) ----------

/** The next "nice" number ≥ x: 1, 2, 2.5, 5 × 10ᵏ. */
export function niceCeil(x: number): number {
  if (!(x > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(x));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= x * (1 - 1e-12)) return m * p;
  return 10 * p;
}

export interface ChartRange {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  scale: 'linear' | 'log';
}

/** The y range: 0 (log: the smallest positive value, down to a power of 10) to a nice max. */
export function chartRange(d: GrowthChartDiagram, fs: GrowthFunction[]): ChartRange {
  const xMin = d.xMin ?? 1;
  const scale = d.scale ?? 'linear';
  const xs = axisPoints(xMin, d.xMax, scale, 400);
  let hi = 0;
  let lo = Infinity;
  for (const f of fs) {
    for (const x of xs) {
      const y = evaluate(f.expr, x);
      if (!Number.isFinite(y)) continue;
      hi = Math.max(hi, y);
      if (y > 0) lo = Math.min(lo, y);
    }
  }
  if (scale === 'log') {
    const yMin = 10 ** Math.floor(Math.log10(Number.isFinite(lo) ? lo : 1));
    return { xMin, xMax: d.xMax, yMin, yMax: 10 ** Math.ceil(Math.log10(Math.max(hi, yMin * 10))), scale };
  }
  return { xMin, xMax: d.xMax, yMin: 0, yMax: niceCeil(hi), scale };
}

/** 0…1 position of a value on an axis. */
export function axisFraction(v: number, lo: number, hi: number, scale: 'linear' | 'log'): number {
  if (scale === 'log') {
    if (v <= 0) return 0;
    return (Math.log10(v) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo));
  }
  return (v - lo) / (hi - lo);
}

/** Tick values: powers of 10 (log), or about 4 nice steps (linear). */
export function ticks(lo: number, hi: number, scale: 'linear' | 'log'): number[] {
  if (scale === 'log') {
    const out: number[] = [];
    const a = Math.ceil(Math.log10(lo) - 1e-9);
    const b = Math.floor(Math.log10(hi) + 1e-9);
    const step = Math.max(1, Math.ceil((b - a + 1) / 6));
    for (let e = a; e <= b; e += step) out.push(10 ** e);
    return out;
  }
  const step = niceCeil((hi - lo) / 4);
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Number(v.toPrecision(12)));
  return out;
}

/** Short axis labels: 1k, 2.5M, 10⁹. */
export function shortNumber(v: number): string {
  if (v === 0) return '0';
  if (v >= 1e9 && Number.isInteger(Math.log10(v))) return `10${'⁰¹²³⁴⁵⁶⁷⁸⁹'.split('').reduce((s, c, k) => s.replaceAll(String(k), c), String(Math.log10(v)))}`;
  for (const [unit, size] of [['B', 1e9], ['M', 1e6], ['k', 1e3]] as const) {
    if (Math.abs(v) >= size) return `${Number((v / size).toPrecision(3))}${unit}`;
  }
  return String(Number(v.toPrecision(3)));
}
