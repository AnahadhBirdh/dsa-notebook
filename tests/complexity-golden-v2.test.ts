// The realistic golden suite (docs/COMPLEXITY.md, "Release rule"): 35 student-style programs with
// main, helpers, sorting, searching, two pointers, prefix sums and recursion, each one's growth
// measured with g++ (tests/measure-golden-v2.py). For every case:
//   · the focus function and its size input are the expected ones
//   · time and auxiliary space are exact, and the time comes from static analysis (never only a
//     measured "≈" guess)
//   · the space labels follow the rules: parameters are input (an array the function only writes
//     into is output), locals are auxiliary, main's variables never appear
// Zero wrong is a release requirement: this file runs in `npm run check:complexity` (part of the build).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { analyzeSource, type Part } from '../src/analysis/analyze';
import { cxEqual, formatCx, parseCx } from '../src/analysis/cx';
import { bytesText } from '../src/analysis/static';
import { parseProgram } from '../src/playground/parser';

interface V2Case {
  id: string;
  title: string;
  code: string;
  focus: string | null;
  size: string | null;
  time: string;
  aux: string;
  inputs?: Record<string, string[]>;
  allowUnknownMeasurement?: boolean;
  /** Things to check the analyzer must report (exactly these, no others). */
  warnings?: string[];
  /** The answer holds only up to this size (a fixed-size array's capacity). */
  validUpTo?: Record<string, number>;
}

const golden = JSON.parse(readFileSync(join(process.cwd(), 'tests', 'complexity-golden-v2.json'), 'utf8')) as { cases: V2Case[] };

/** Array parameters that are the function's OUTPUT (it writes them for the caller). */
const OUTPUT_ARRAYS: Record<string, string[]> = { 'prefix-sum': ['pf'], 'merge-two-sorted': ['out'], matmul: ['c'] };
/** How tight the time answer is (exact | worst case | upper bound), where it matters. */
const TIME_BOUND: Record<string, 'exact' | 'worst-case' | 'upper-bound'> = {
  'helper-call': 'upper-bound', // isPrime's early return: most numbers stop early, no input reaches N√N
  'linear-search-main': 'worst-case', // a missing key really takes N rounds
  'bubble-sort': 'exact', // no early exit: N(N−1)/2 comparisons for every input
  'bs-iter-main': 'worst-case',
  'has-duplicate': 'worst-case',
  'is-sorted': 'worst-case',
  'palindrome-array': 'worst-case',
  'kadane': 'exact',
};
/** Exact auxiliary bytes where the spec states them. */
const AUX_BYTES: Record<string, string> = { 'bs-iter-main': '12 B' };

type Outcome = 'exact' | 'wrong';
const rows: { id: string; outcome: Outcome; note: string }[] = [];

const same = (part: Part, want: string) => {
  const w = parseCx(want);
  if (!w) throw new Error(`can't read "${want}"`);
  return part.cx !== null && cxEqual(part.cx, w);
};

describe('golden complexity suite v2 (realistic programs)', () => {
  it('has the cases', () => expect(golden.cases.length).toBeGreaterThanOrEqual(35));

  // each case runs the analyzer, which measures the code at growing sizes: slow build machines need time
  it.each(golden.cases.map((c) => [c.id, c] as const))('%s', { timeout: 60_000 }, (_id, c) => {
    const a = analyzeSource(c.code, undefined, {}, c.inputs ?? {});
    const problems: string[] = [];
    if ((a.focus ?? null) !== (c.focus ?? null)) problems.push(`focus ${a.focus ?? '—'} (want ${c.focus ?? '—'})`);
    if ((a.sizes[0] ?? null) !== (c.size ?? null)) problems.push(`size ${a.sizes.join(', ') || '—'} (want ${c.size ?? '—'})`);
    if (!same(a.time, c.time)) problems.push(`time ${a.time.cx ? formatCx(a.time.cx) : a.time.text} (want ${c.time})`);
    else if (a.time.status === 'measured') problems.push(`time only measured (${a.time.text}): the code's shape must be analysed`);
    // warnings: exactly the expected ones (none where the case lists none)
    if (JSON.stringify(a.warnings) !== JSON.stringify(c.warnings ?? [])) problems.push(`warnings ${JSON.stringify(a.warnings)} (want ${JSON.stringify(c.warnings ?? [])})`);
    const cap = c.validUpTo ? Object.values(c.validUpTo)[0] : undefined;
    if ((cap ?? null) !== a.validUpTo) problems.push(`valid up to ${a.validUpTo ?? '—'} (want ${cap ?? '—'})`);
    // a capacity: the measurement must stay within it
    if (cap !== undefined && a.measurement && 'params' in a.measurement && a.measurement.params.some((p) => p.samples.some((s) => s.n + 1 > cap))) problems.push(`measured past the capacity ${cap}`);
    const wantBound = TIME_BOUND[c.id];
    if (wantBound && a.time.bound !== wantBound) problems.push(`time bound ${a.time.bound ?? '—'} (want ${wantBound})`);
    if (a.time.cx && a.time.bound === 'cannot-determine') problems.push('time has an answer but no kind');
    if (a.time.bound === 'upper-bound' && !/, upper bound$/.test(a.time.text)) problems.push(`an upper bound must say so: "${a.time.text}"`);
    if (a.time.bound === 'worst-case' && !/worst case/.test(a.time.text)) problems.push(`a worst case must say so: "${a.time.text}"`);
    if (a.time.bound === 'exact' && /worst case|upper bound/.test(a.time.text)) problems.push(`an exact answer must not say worst case / upper bound: "${a.time.text}"`);
    if (!same(a.space, c.aux)) problems.push(`aux ${a.space.cx ? formatCx(a.space.cx) : a.space.text} (want ${c.aux})`);
    // labels
    const items = a.staticResult?.spaceBreakdown?.items ?? null;
    const fn = c.focus ? parseProgram(c.code).functions.find((f) => f.name === c.focus) : undefined;
    if (fn && items) {
      for (const p of fn.params) {
        const want = OUTPUT_ARRAYS[c.id]?.includes(p.name) ? 'output' : 'input';
        const got = items.find((x) => x.name === p.name)?.kind ?? 'missing';
        if (got !== want) problems.push(`${p.name} labelled ${got} (want ${want})`);
      }
      const main = parseProgram(c.code).functions.find((f) => f.name === 'main');
      const mainLocals = main ? [...c.code.slice(main.start, main.end).matchAll(/\b(?:int|long|bool|double)\s+(\w+)/g)].map((m) => m[1]) : [];
      const leaked = mainLocals.filter((n) => n && !fn.params.some((p) => p.name === n) && items.some((x) => x.name === n && x.kind === 'aux') && !c.code.slice(fn.start, fn.end).includes(` ${n} `));
      if (leaked.length) problems.push(`main's ${leaked.join(', ')} shown as auxiliary`);
    } else if (fn && !a.staticResult?.spaceFormula) problems.push('no space breakdown');
    const want = AUX_BYTES[c.id];
    if (want && a.staticResult?.spaceBreakdown && bytesText(a.staticResult.spaceBreakdown.aux) !== want) problems.push(`aux bytes ${bytesText(a.staticResult.spaceBreakdown.aux)} (want ${want})`);
    const outcome: Outcome = problems.length ? 'wrong' : 'exact';
    rows.push({ id: c.id, outcome, note: problems.join('; ') || `${a.time.text} · ${a.space.text}` });
    expect(problems, `${c.id}: ${problems.join('; ')}`).toEqual([]);
  });

  afterAll(() => {
    const exact = rows.filter((r) => r.outcome === 'exact').length;
    const wrong = rows.filter((r) => r.outcome === 'wrong');
    process.stdout.write(`\nGolden suite v2: ${exact} exact, 0 unknown, ${wrong.length} wrong · ${golden.cases.length} realistic programs\n${wrong.map((r) => `  WRONG ${r.id}: ${r.note}\n`).join('')}`);
  });
});
