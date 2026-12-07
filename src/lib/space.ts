// The maths and narration of `space-tally` and `tle-check` (docs/LESSON_FORMAT.md, Class 6).
// Every number is computed from the formulas (src/lib/mathExpr.ts), so totals are always right.

import type { SpaceTallyDiagram, TleCheckDiagram } from '../types/lesson';
import { evaluate, formatNumber, pretty, superscript } from './mathExpr';

// ---------- space-tally ----------

export type SpaceItem = SpaceTallyDiagram['items'][number];

/** Does a byte formula grow with N? */
export const grows = (expr: string) => evaluate(expr, 1) !== evaluate(expr, 1000);

/** The bytes as the notes write them: "4", "4N", "8N²". */
export const bytesText = (expr: string) => pretty(expr).replace(/ × /g, '');

export function spaceItemSay(d: SpaceTallyDiagram, item: SpaceItem, k: number): string {
  if (item.say) return item.say;
  const b = bytesText(item.bytes);
  if (item.kind === 'input') return `\`${item.decl}\` is the **input**: ${b} B. Not counted in auxiliary space.`;
  if (item.kind === 'output') return `\`${item.decl}\` is the **output** (it is returned): ${b} B. Not auxiliary.`;
  if (grows(item.bytes)) return `\`${item.decl}\` → **${b} B** (with N = ${formatNumber(d.n)}: ${formatNumber(evaluate(item.bytes, d.n))} B). It grows with N.`;
  const firstAux = d.items.findIndex((x) => x.kind === 'aux') === k;
  return `\`${item.decl}\` → **${b} B** of extra space.${firstAux ? ' (int = 4 B, long = 8 B)' : ''}`;
}

export function spaceFrames(d: SpaceTallyDiagram): string[] {
  return [
    ...d.items.map((item, k) => spaceItemSay(d, item, k)),
    `Auxiliary space = **${d.aux.text}**. Keep the highest order term, drop constants → **${d.aux.bigO}**.`,
    ...(d.total ? [`Total space = input + output + extra = **${d.total.text}** → ${d.total.bigO}.`] : []),
  ];
}

/** Sums of the item formulas that disagree with the stated totals (N = 1 … 30): for check:lessons. */
export function spaceSumErrors(d: SpaceTallyDiagram): string[] {
  const errors: string[] = [];
  for (let n = 1; n <= 30; n++) {
    const aux = d.items.filter((x) => x.kind === 'aux').reduce((s, x) => s + evaluate(x.bytes, n), 0);
    if (Math.abs(aux - evaluate(d.aux.expr, n)) > 1e-9) {
      errors.push(`the auxiliary items add up to ${aux} B at N = ${n}, but aux.expr gives ${evaluate(d.aux.expr, n)} B`);
      break;
    }
  }
  if (d.total) {
    for (let n = 1; n <= 30; n++) {
      const all = d.items.reduce((s, x) => s + evaluate(x.bytes, n), 0);
      if (Math.abs(all - evaluate(d.total.expr, n)) > 1e-9) {
        errors.push(`all items add up to ${all} B at N = ${n}, but total.expr gives ${evaluate(d.total.expr, n)} B`);
        break;
      }
    }
  }
  return errors;
}

// ---------- tle-check ----------

/** The notes' rule: 10⁸ iterations per second, a 1 second limit. */
export const PER_SECOND = 1e8;
export type Verdict = 'works' | 'might fail or pass' | 'TLE';

/**
 * works < 5×10⁷ · might fail or pass 5×10⁷ … 10⁸ · TLE > 10⁸ (the band is Extra; the words are the
 * notes'). The same rule as the Learn-mode `machine` scene (10 instructions per iteration, 10⁹ per
 * second, 1 s), so the two never disagree.
 */
export function verdictOf(iterations: number): Verdict {
  if (iterations < 5e7) return 'works';
  if (iterations <= 1e8) return 'might fail or pass';
  return 'TLE';
}

/** "10⁵", "1.66 × 10⁶", "45,000" (exact powers of ten and big numbers in powers of ten). */
export function iterationsText(x: number): string {
  if (!Number.isFinite(x)) return '∞';
  if (x < 1e6) return formatNumber(Math.round(x));
  const e = Math.floor(Math.log10(x) + 1e-12);
  const m = x / 10 ** e;
  const mant = Number(m.toPrecision(3));
  if (Math.abs(mant - 1) < 1e-9) return `10${superscript(String(e))}`;
  if (mant >= 10) return `10${superscript(String(e + 1))}`;
  return `${mant} × 10${superscript(String(e))}`;
}

/** "0.001 sec", "1.7 min", "317 years". */
export function timeText(seconds: number): string {
  if (!Number.isFinite(seconds)) return 'forever';
  const r = (v: number) => (v >= 100 ? Math.round(v).toLocaleString('en') : String(Number(v.toPrecision(2))));
  if (seconds < 60) return `${r(seconds)} sec`;
  if (seconds < 3600) return `${r(seconds / 60)} min`;
  if (seconds < 86400) return `${r(seconds / 3600)} hours`;
  if (seconds < 365 * 86400) return `${r(seconds / 86400)} days`;
  return `${r(seconds / (365 * 86400))} years`;
}

export interface TleRow {
  label: string;
  iterations: number;
  text: string;
  time: string;
  verdict: Verdict;
}

export function tleRows(d: TleCheckDiagram, n = d.n): TleRow[] {
  return d.exprs.map((e) => {
    const iterations = evaluate(e.expr, n);
    return { label: e.label, iterations, text: iterationsText(iterations), time: timeText(iterations / PER_SECOND), verdict: verdictOf(iterations) };
  });
}

export const tleSay = (r: TleRow, n: number) => `${r.label} with N = ${iterationsText(n)}: about **${r.text}** iterations ≈ ${r.time} → **${r.verdict}**.`;

export function tleFrames(d: TleCheckDiagram): string[] {
  return tleRows(d).map((r) => tleSay(r, d.n));
}

/** Seconds for a count of iterations at 10⁸ per second, for a sentence: "under 0.01", "0.32", "100". */
export function secondsText(iterations: number): string {
  const s = iterations / 1e8;
  if (s < 0.01) return 'under 0.01';
  if (s < 10) return String(Number(s.toPrecision(2)));
  return formatNumber(Math.round(s));
}
