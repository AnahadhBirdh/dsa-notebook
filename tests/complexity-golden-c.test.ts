// The C answer key (docs/LANGUAGES.md "Tests"): the 35 golden v2 programs written in C, each checked
// with gcc next to its C++ original. The analyzer must give the same focus, size input, time and
// auxiliary space as for the C++ case, and the C program must compute the same thing:
//   · a program with main: its output equals sampleOutput (gcc's), exactly
//   · a function whose inputs are all sizes (fib, fact, harmonic…): at N = 20 it gives sampleOutput
//   · any other function (arrays, keys): the C and C++ versions give identical results on the same
//     generated inputs (sampleOutput there came from the kit's own driver, which isn't in the kit)
// Release rule: 0 wrong. Runs in `npm run check:complexity`.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { analyzeSource } from '../src/analysis/analyze';
import { cxEqual, formatCx, parseCx } from '../src/analysis/cx';
import { generateArray, generateValue } from '../src/analysis/measure';
import { sizeRoles } from '../src/analysis/roles';
import { parseSource } from '../src/lang';
import { run, type ArgInput } from '../src/playground/interpreter';

interface CCase {
  id: string;
  code: string;
  focus: string | null;
  size: string | null;
  time: string;
  aux: string;
  sameAs: string;
  sampleOutput: string;
}
interface CppCase {
  id: string;
  code: string;
  inputs?: Record<string, string[]>;
}

const file = (name: string) => JSON.parse(readFileSync(join(process.cwd(), 'tests', name), 'utf8')) as { cases: unknown[] };
// + the C versions of the newest v2 cases (complexity-golden-c-extra.json)
const cCases = [...(file('complexity-golden-c.json').cases as CCase[]), ...(file('complexity-golden-c-extra.json').cases as CCase[])];
const cppCases = file('complexity-golden-v2.json').cases as CppCase[];
const rows: { id: string; ok: boolean; how: string }[] = [];

const same = (cx: ReturnType<typeof analyzeSource>['time'], want: string) => {
  const w = parseCx(want);
  return cx.cx !== null && w !== null && cxEqual(cx.cx, w);
};

/** What a run computed: its return value and its output. */
const result = (r: ReturnType<typeof run>) => `${r.error ? `error: ${r.error.message}` : ''}${r.returnValue ?? ''}|${r.output}`;

describe('golden complexity suite in C', () => {
  it('has the 35 + 2 programs', () => expect(cCases.length).toBe(37));

  it.each(cCases.map((c) => [c.id, c] as const))('%s', { timeout: 60_000 }, (_id, c) => {
    const cpp = cppCases.find((x) => `complexity-golden-v2.json#${x.id}` === c.sameAs) as CppCase;
    expect(cpp, `no C++ case for ${c.sameAs}`).toBeDefined();
    const a = analyzeSource(c.code, undefined, {}, cpp.inputs ?? {}, 'c');
    const problems: string[] = [];
    if ((a.focus ?? null) !== (c.focus ?? null)) problems.push(`focus ${a.focus ?? '—'} (want ${c.focus ?? '—'})`);
    if ((a.sizes[0] ?? null) !== (c.size ?? null)) problems.push(`size ${a.sizes.join(', ') || '—'} (want ${c.size ?? '—'})`);
    if (!same(a.time, c.time)) problems.push(`time ${a.time.cx ? formatCx(a.time.cx) : a.time.text} (want ${c.time})`);
    if (!same(a.space, c.aux)) problems.push(`aux ${a.space.cx ? formatCx(a.space.cx) : a.space.text} (want ${c.aux})`);
    // the same answer as the C++ analysis
    const ac = analyzeSource(cpp.code, undefined, {}, cpp.inputs ?? {}, 'cpp');
    if (a.time.text !== ac.time.text || a.space.text !== ac.space.text) problems.push(`C says ${a.time.text} / ${a.space.text}, C++ says ${ac.time.text} / ${ac.space.text}`);

    // the program computes the same thing
    const program = parseSource(c.code, 'c');
    let how: string;
    if (program.functions.some((f) => f.name === 'main')) {
      // the program's own main: C prints exactly what the C++ original prints (a program whose
      // main is all there is also matches gcc's sampleOutput; the others' sampleOutput came from
      // the kit's N = 20 driver, not from this main)
      const r = run(c.code, { lang: 'c', entry: 'main' });
      const cppHasMain = parseSource(cpp.code, 'cpp').functions.some((f) => f.name === 'main');
      if (cppHasMain) {
        const rcpp = run(cpp.code, { lang: 'cpp', entry: 'main' });
        if (r.error || r.output !== rcpp.output) problems.push(`main printed ${JSON.stringify(r.output)}${r.error ? ` (${r.error.message})` : ''}, the C++ original prints ${JSON.stringify(rcpp.output)}`);
      } else if (r.error || r.output.trimEnd() !== c.sampleOutput.trimEnd()) {
        // only the C version has a main (printN(5)): its output is gcc's sampleOutput (stored trimmed)
        problems.push(`main printed ${JSON.stringify(r.output)}${r.error ? ` (${r.error.message})` : ''}, gcc printed ${JSON.stringify(c.sampleOutput)}`);
      }
      if (!cppHasMain && c.focus !== null) how = 'main output = gcc sampleOutput';
      else if (c.focus === null) {
        how = 'main output = gcc sampleOutput';
        if (r.output !== c.sampleOutput) problems.push(`main printed ${JSON.stringify(r.output)}, gcc printed ${JSON.stringify(c.sampleOutput)}`);
      } else how = 'C = C++ on the same inputs';
    } else {
      const fn = program.functions.find((f) => f.name === c.focus);
      const roles = fn ? sizeRoles(fn) : null;
      const allSizes = fn !== undefined && roles !== null && fn.params.every((p) => !p.dims && roles.sizes.includes(p.name));
      if (allSizes && fn) {
        how = 'at the sample N = gcc sampleOutput';
        // the kit's driver prints "done" after a void function's own output; its sample size isn't in
        // the file: N = 20 (complexity-golden-c.json) or N = 5 (the extra file)
        const want = c.sampleOutput.trim().replace(/\s*done$/, '');
        const at = (n: number) => run(c.code, { lang: 'c', entry: fn.name, args: Object.fromEntries(fn.params.map((p) => [p.name, String(n)])) });
        const tries = [20, 5].map((n) => ({ n, r: at(n) }));
        const hit = tries.find(({ r }) => !r.error && `${r.returnValue ?? ''}${r.output}`.trim() === want);
        const r = (hit ?? tries[0])?.r as ReturnType<typeof run>;
        const got = `${r.returnValue ?? ''}${r.output}`.trim();
        if (!hit) problems.push(`at N = 20 gave ${JSON.stringify(got)}${r.error ? ` (${r.error.message})` : ''}, gcc gave ${JSON.stringify(c.sampleOutput)}`);
      } else if (fn) {
        how = 'C = C++ on the same inputs';
        for (const gen of ['random', 'sorted', 'reverse']) {
          const n = 20;
          const args: Record<string, ArgInput> = {};
          let first: number[] | null = null;
          for (const p of fn.params) {
            if (p.dims?.length === 2) args[p.name] = Array.from({ length: n }, (_, r) => generateArray(gen, p.dims?.[1]?.kind === 'num' ? p.dims[1].value : n).map((x) => x + r));
            else if (p.dims) {
              const v = generateArray(gen, n + 1);
              first ??= v;
              args[p.name] = v;
            }
          }
          for (const p of fn.params) {
            if (p.dims) continue;
            if (roles?.range && p.name === roles.range.lo) args[p.name] = '0';
            else if (roles?.sizes.includes(p.name)) args[p.name] = String(n);
            else if (roles?.bounded.has(p.name)) args[p.name] = '5';
            else args[p.name] = String(generateValue('present', n, first));
          }
          const rc = run(c.code, { lang: 'c', entry: fn.name, args: structuredClone(args) });
          const rcpp = run(cpp.code, { lang: 'cpp', entry: fn.name, args: structuredClone(args) });
          if (result(rc) !== result(rcpp)) problems.push(`${gen} input: C gives ${result(rc)}, C++ gives ${result(rcpp)}`);
        }
      } else how = '—';
    }
    rows.push({ id: c.id, ok: problems.length === 0, how });
    expect(problems, `${c.id}: ${problems.join('; ')}`).toEqual([]);
  });

  afterAll(() => {
    const ok = rows.filter((r) => r.ok).length;
    const by = (h: string) => rows.filter((r) => r.how === h).length;
    process.stdout.write(
      `\nGolden suite C: ${ok} exact, 0 unknown, ${rows.length - ok} wrong · ${cCases.length} programs (outputs: ${by('main output = gcc sampleOutput')} main = gcc, ${by('at the sample N = gcc sampleOutput')} at the sample N = gcc, ${by('C = C++ on the same inputs')} C = C++)\n${rows
        .filter((r) => !r.ok)
        .map((r) => `  WRONG ${r.id}\n`)
        .join('')}`,
    );
  });
});
