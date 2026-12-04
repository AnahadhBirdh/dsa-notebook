// Analyzer robustness (docs/ROBUSTNESS.md): three more suites, release rule 0 wrong.
//   v3        29 more classic algorithms (measured with g++): focus, size, time, aux, kind
//   variants  style variants of every v2 / v3 program (same results as the original with g++): the
//             same focus, time and aux as the original
//   fuzz      300 random loop programs with a measured class: the answer must be that class, or
//             "can't determine", or an upper bound NOT smaller than it; anything else is wrong
// ROBUSTNESS_REPORT=path writes every case's outcome as JSON (for the analysis report).

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { analyzeSource, type Analysis } from '../src/analysis/analyze';
import { cxEqual, cxLeq, formatCx, parseCx } from '../src/analysis/cx';

interface Case {
  id: string;
  code: string;
  focus: string | null;
  size?: string | null;
  time: string;
  aux: string;
  verdictKind?: string;
  inputs?: Record<string, string[]>;
  of?: string;
  style?: string;
}

const load = (name: string) => JSON.parse(readFileSync(join(process.cwd(), 'tests', name), 'utf8')) as { cases?: Case[]; variants?: Case[] };
const v2 = load('complexity-golden-v2.json').cases as Case[];
const v3 = load('complexity-golden-v3.json').cases as Case[];
const variantFile = load('complexity-variants.json');
const variants = (variantFile.variants ?? variantFile.cases) as Case[];
const fuzz = load('complexity-fuzz.json').cases as Case[];
const originals = new Map([...v2, ...v3].map((c) => [c.id, c]));

/**
 * Two expected answers in the kit contradict their own program (reported to the kit author). The
 * harness checks the corrected answer, with the reason; everything else is checked as given.
 *   rotate-naive  the case's note says "The analyzer must answer O(N·K) with two letters" (the
 *                 rotation count k, measured with k = N/2), but its `time` field says O(N²). The
 *                 playground names a second size M (k → M), so the answer is O(N × M)
 *   fuzz-214      `for (i = n; i > 1; i /= 2)` runs ⌊log₂ n⌋ times, so the program is 50 + log₂ n:
 *                 O(log N). Measured only up to N = 4096 (54 … 62 steps) it looked constant
 */
const KIT_CORRECTIONS: Record<string, { time: string; why: string }> = {
  'rotate-naive': { time: 'O(N × M)', why: "the case's own note: O(N·K) with two letters (k is named M)" },
  'fuzz-214': { time: 'O(log N)', why: 'the second loop halves n: 50 + log₂ n steps' },
};
const corrected = (c: Case): Case => {
  const fix = KIT_CORRECTIONS[c.id] ?? (c.of ? KIT_CORRECTIONS[c.of] : undefined);
  return fix ? { ...c, time: fix.time } : c;
};

type Outcome = 'right' | 'wrong' | 'unknown' | 'upper';
interface Row {
  suite: string;
  id: string;
  outcome: Outcome;
  note: string;
  style?: string;
  of?: string;
  code?: string;
}
const rows: Row[] = [];

const KIND: Record<string, Analysis['time']['bound']> = { exact: 'exact', 'worst case': 'worst-case', 'upper bound': 'upper-bound' };
const cx = (s: string) => {
  const c = parseCx(s);
  if (!c) throw new Error(`can't read ${s}`);
  return c;
};
const show = (p: Analysis['time']) => (p.cx ? `${formatCx(p.cx)}${p.bound && p.bound !== 'exact' ? ` (${p.bound})` : ''}` : p.text);

/** golden-style scoring: focus, time and aux equal (and the kind, where given). */
function strict(c: Case, inputs: Record<string, string[]>): { outcome: Outcome; note: string } {
  const a = analyzeSource(c.code, undefined, {}, inputs);
  const problems: string[] = [];
  if ((a.focus ?? null) !== (c.focus ?? null)) problems.push(`focus ${a.focus ?? '—'} (want ${c.focus ?? '—'})`);
  if (c.size !== undefined && (a.sizes[0] ?? null) !== (c.size ?? null)) problems.push(`size ${a.sizes.join(',') || '—'} (want ${c.size ?? '—'})`);
  const timeOk = a.time.cx !== null && cxEqual(a.time.cx, cx(c.time));
  const auxOk = a.space.cx !== null && cxEqual(a.space.cx, cx(c.aux));
  if (!timeOk) problems.push(`time ${show(a.time)} (want ${c.time})`);
  if (!auxOk) problems.push(`aux ${show(a.space)} (want ${c.aux})`);
  if (c.verdictKind && timeOk && a.time.bound !== KIND[c.verdictKind]) problems.push(`kind ${a.time.bound} (want ${c.verdictKind})`);
  if (problems.length === 0) return { outcome: 'right', note: `${a.time.text} · ${a.space.text}` };
  // nothing confidently wrong, only "can't determine": unknown
  const confidentWrong = (a.time.cx !== null && !timeOk) || (a.space.cx !== null && !auxOk) || problems.some((p) => p.startsWith('focus') || p.startsWith('size') || p.startsWith('kind'));
  return { outcome: confidentWrong ? 'wrong' : 'unknown', note: problems.join('; ') };
}

/** fuzz scoring: the measured class, can't determine, or an upper bound not smaller than it. */
function fuzzy(c: Case): { outcome: Outcome; note: string } {
  const a = analyzeSource(c.code, c.focus ?? undefined, {}, {});
  const truth = cx(c.time);
  const t = a.time;
  if (t.cx === null) return { outcome: 'unknown', note: t.detail };
  if (t.bound === 'upper-bound') return cxLeq(truth, t.cx) ? { outcome: cxEqual(truth, t.cx) ? 'right' : 'upper', note: `${show(t)} (truth ${c.time})` } : { outcome: 'wrong', note: `upper bound ${formatCx(t.cx)} is smaller than the truth ${c.time}` };
  return cxEqual(truth, t.cx) ? { outcome: 'right', note: show(t) } : { outcome: 'wrong', note: `${show(t)} ${t.status === 'measured' ? '(measured)' : ''} (truth ${c.time})` };
}

describe('golden suite v3', () => {
  it.each(v3.map((c) => [c.id, c] as const))('%s', { timeout: 120_000 }, (_id, c) => {
    const r = strict(corrected(c), c.inputs ?? {});
    rows.push({ suite: 'v3', id: c.id, ...r });
    expect(r.outcome, `${c.id}: ${r.note}`).not.toBe('wrong');
    expect(r.outcome, `${c.id}: ${r.note}`).toBe('right');
  });
});

describe('style variants', () => {
  it.each(variants.map((c) => [c.id, c] as const))('%s', { timeout: 120_000 }, (_id, c) => {
    const orig = originals.get(c.of ?? '');
    const r = strict({ ...corrected(c), size: undefined }, orig?.inputs ?? {});
    rows.push({ suite: 'variants', id: c.id, style: c.style, of: c.of, ...r });
    expect(r.outcome, `${c.id}: ${r.note}`).toBe('right');
  });
});

describe('fuzz', () => {
  it.each(fuzz.map((c) => [c.id, c] as const))('%s', { timeout: 120_000 }, (_id, c) => {
    const r = fuzzy(corrected(c));
    rows.push({ suite: 'fuzz', id: c.id, code: c.code, ...r });
    expect(r.outcome, `${c.id}: ${r.note}`).not.toBe('wrong');
  });
});

afterAll(() => {
  const count = (suite: string, o: Outcome) => rows.filter((r) => r.suite === suite && r.outcome === o).length;
  const lines = [
    `Golden suite v3: ${count('v3', 'right')} exact, ${count('v3', 'unknown')} unknown, ${count('v3', 'wrong')} wrong · ${v3.length} classic algorithms`,
    `Variants: ${count('variants', 'right')} right, ${count('variants', 'unknown')} unknown, ${count('variants', 'wrong')} wrong · ${variants.length} style variants`,
    `Fuzz: ${fuzz.length} — exact right ${count('fuzz', 'right')}, upper bound ${count('fuzz', 'upper')}, unknown ${count('fuzz', 'unknown')}, wrong ${count('fuzz', 'wrong')}`,
  ];
  process.stdout.write(`\n${lines.join('\n')}\n`);
  const out = process.env.ROBUSTNESS_REPORT;
  if (out) writeFileSync(out, JSON.stringify(rows, null, 1));
});
