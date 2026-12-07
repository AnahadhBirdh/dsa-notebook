// The v4 golden suite (docs/STL_V4.md "Tests", release rule: 0 wrong): 24 STL and LeetCode-format
// programs, each checked with g++ (tests/make-v4-key.py). For every case:
//   · the interpreter prints exactly what g++ printed for its sample main (`sampleOutput`)
//   · the analyzer picks the expected focus function and size input
//   · time and auxiliary space are the expected classes, the time comes from reading the code (not
//     only a measured "≈"), and the verdict kind matches: `average` for code whose bound rests on
//     hashing (shown with its worst-case line), `exact` otherwise (a worst case / upper bound of an
//     early exit is still a non-hashing answer)
// Part of `npm run check:complexity` (the build).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { analyzeSource, verdictLabel, type Part } from '../src/analysis/analyze';
import { cxEqual, formatCx, parseCx } from '../src/analysis/cx';
import { run } from '../src/playground/interpreter';

interface V4Case {
  id: string;
  title: string;
  code: string;
  sampleMain?: string;
  sampleOutput: string;
  focus: string;
  size: string;
  time: string;
  aux: string;
  verdictKind: 'exact' | 'average';
}

const golden = JSON.parse(readFileSync(join(process.cwd(), 'tests', 'complexity-golden-v4.json'), 'utf8')) as { cases: V4Case[] };

const same = (part: Part, want: string) => {
  const w = parseCx(want.replace(/·/g, ' × '));
  if (!w) throw new Error(`can't read "${want}"`);
  return part.cx !== null && cxEqual(part.cx, w);
};

const rows: { id: string; ok: boolean; note: string }[] = [];

describe('golden complexity suite v4 (STL and LeetCode format)', () => {
  it('has the 24 cases (23 + merge-sort-vector)', () => expect(golden.cases.length).toBe(24));

  it.each(golden.cases.map((c) => [c.id, c] as const))('%s', { timeout: 120_000 }, (_id, c) => {
    const problems: string[] = [];
    // 1. it runs like g++
    const program = c.sampleMain ? `${c.code}\nint main() {\n    ${c.sampleMain}\n    return 0;\n}\n` : c.code;
    const r = run(program, { entry: 'main' });
    if (!r.ok) problems.push(`run error: ${r.error?.message ?? ''}`);
    else if (r.output !== c.sampleOutput) problems.push(`prints ${JSON.stringify(r.output)} (g++: ${JSON.stringify(c.sampleOutput)})`);
    // 2. the analysis of the code itself
    const a = analyzeSource(c.code);
    if (a.focus !== c.focus) problems.push(`focus ${a.focus ?? '—'} (want ${c.focus})`);
    if ((a.sizes[0] ?? null) !== c.size) problems.push(`size ${a.sizes.join(', ') || '—'} (want ${c.size})`);
    if (!same(a.time, c.time)) problems.push(`time ${a.time.cx ? formatCx(a.time.cx) : a.time.text} (want ${c.time}) [${a.why ?? a.time.detail}]`);
    else if (a.time.status === 'measured') problems.push(`time only measured (${a.time.text})`);
    if (!same(a.space, c.aux)) problems.push(`aux ${a.space.cx ? formatCx(a.space.cx) : a.space.text} (want ${c.aux}) [${a.space.detail}]`);
    const kind = a.time.bound === 'average' ? 'average' : a.time.bound === 'cannot-determine' ? 'none' : 'exact';
    if (kind !== c.verdictKind) problems.push(`verdict kind ${a.time.bound} (want ${c.verdictKind})`);
    if (a.time.bound === 'average') {
      if (!/ average/.test(a.time.text)) problems.push(`an average must say so: "${a.time.text}"`);
      if (!a.time.hashWorst || !/worst case if many hash collisions/.test(verdictLabel(a.time))) problems.push(`an average needs its worst-case line: "${verdictLabel(a.time)}"`);
    }
    rows.push({ id: c.id, ok: problems.length === 0, note: problems.join('; ') || `${verdictLabel(a.time)} · ${a.space.text}` });
    expect(problems, `${c.id}: ${problems.join('; ')}`).toEqual([]);
  });

  afterAll(() => {
    const ok = rows.filter((r) => r.ok).length;
    const wrong = rows.filter((r) => !r.ok);
    process.stdout.write(`\nGolden suite v4: ${ok} exact, 0 unknown, ${wrong.length} wrong · ${golden.cases.length} STL / LeetCode programs\n${wrong.map((r) => `  WRONG ${r.id}: ${r.note}\n`).join('')}`);
  });
});
