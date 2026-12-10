// The Playground on real programs (tests/playground-corpus.json): every program must
//   1. print exactly what gcc / g++ printed,
//   2. get a picture that passes its checks (nested loops: the run's own loops, one start, the
//      right counts; recursion: the call stack),
//   3. never show a growth answer without a verdict (no verdict → a reason in words).
// Then the same picture checks on every other program the tests know (complexity sets, ~1,000).
// A wrong picture fails here before a student sees it. Add a program: tests/make-playground-corpus.py.
import { describe, expect, it } from 'vitest';
import corpus from './playground-corpus.json';
import golden from './complexity-golden.json';
import goldenC from './complexity-golden-c.json';
import goldenV2 from './complexity-golden-v2.json';
import goldenV3 from './complexity-golden-v3.json';
import goldenV4 from './complexity-golden-v4.json';
import variants from './complexity-variants.json';
import fuzz from './complexity-fuzz.json';
import { run } from '../src/playground/interpreter';
import { analysisInfo } from '../src/playground/analysisInfo';
import { buildCodeRun, callBoxes } from '../src/lib/codeRun';
import { rowsFromTable } from '../src/lib/nestedRows';
import { nestedProblems, shapeOf } from '../src/playground/sceneShape';
import { whyUnknown } from '../src/playground/honest';
import { parseSource, type LangId } from '../src/lang';
import type { RunInfo } from '../src/playground/protocol';

interface Program { id: string; lang: LangId; code: string; stdin: string; gcc: string; playground?: 'not supported yet' }
const programs = (corpus as { programs: Program[] }).programs;

/** The picture the Playground would show for this run, checked; [] = fine. */
function pictureProblems(r: RunInfo, code: string, lang: LangId, entry: string, args: Record<string, string> = {}, stdin = ''): string[] {
  const shape = shapeOf(r, code, lang);
  if (shape === 'nested') {
    const problems = nestedProblems(r, code);
    const table = buildCodeRun({ type: 'code-run', view: 'iterations' } as never, r, null).frames.at(-1)?.table;
    if (!table) return [...problems, 'nested picture without rows'];
    const p = rowsFromTable(table, code);
    const lines = code.split('\n');
    for (const n of [p.lines?.outer, p.lines?.inner]) if (!n || !/\b(for|while)\s*\(/.test(lines[n - 1] ?? '')) problems.push(`lit line ${n} is not a loop`);
    if (table.inner !== table.rows.reduce((a, x) => a + x.count, 0) && !(table.rows.length >= 16)) problems.push('inner tile ≠ cubes drawn');
    return problems;
  }
  if (shape === 'calls') {
    const traced = run(code, { lang, entry, args, trace: true, stdin }) as unknown as RunInfo & { trace: never };
    const boxes = callBoxes((traced as unknown as { trace: never[] }).trace ?? [], traced.entryCall ?? `${entry}()`);
    if (boxes.length === 0) return ['call-stack picture without boxes'];
  }
  return [];
}

describe('the Playground on real programs (output = gcc, honest picture, honest complexity)', () => {
  for (const p of programs) {
    it(p.id, () => {
      const r = run(p.code, { lang: p.lang, entry: 'main', stdin: p.stdin }) as unknown as RunInfo;
      if (p.playground === 'not supported yet') {
        // honest: a clear "not supported yet", never a wrong output
        expect(r.error?.message ?? '').toContain('Not supported in the playground yet');
        return;
      }
      expect(r.error?.message ?? null).toBeNull();
      expect(r.output).toBe(p.gcc);
      expect(pictureProblems(r, p.code, p.lang, 'main', {}, p.stdin)).toEqual([]);
      const a = analysisInfo({ source: p.code, entry: 'main', args: {}, lang: p.lang });
      if (a.time.cx === null) {
        expect(a.tleLine).toBeNull();
        if (a.time.status === 'unknown') expect(whyUnknown(a, p.code).length).toBeGreaterThan(20);
      }
    });
  }
  it('has programs from every part of the course', () => {
    const ids = programs.map((p) => p.id);
    for (const topic of ['loops', 'recursive', 'array', 'prefix', 'matrix', 'bits', 'mod', 'strings', 'sort', 'search', 'cpp_'])
      expect(ids.some((id) => id.includes(topic)), topic).toBe(true);
  });
});

// ---------- the picture checks on every program the complexity tests know ----------

type Case = { id: string; code: string; lang?: string };
const sets: [string, Case[], LangId][] = [
  ['golden', Object.values(golden as Record<string, unknown>).flat() as Case[], 'cpp'],
  ['golden-c', Object.values(goldenC as Record<string, unknown>).flat() as Case[], 'c'],
  ['golden-v2', Object.values(goldenV2 as Record<string, unknown>).flat() as Case[], 'cpp'],
  ['golden-v3', Object.values(goldenV3 as Record<string, unknown>).flat() as Case[], 'cpp'],
  ['golden-v4', Object.values(goldenV4 as Record<string, unknown>).flat() as Case[], 'cpp'],
  ['variants', Object.values(variants as Record<string, unknown>).flat() as Case[], 'cpp'],
  ['fuzz', Object.values(fuzz as Record<string, unknown>).flat() as Case[], 'cpp'],
];

/** Small inputs for a function's int parameters (arrays: a few values), like the Playground's run bar. */
function smallArgs(code: string, lang: LangId, name: string): Record<string, string> | null {
  try {
    const fn = parseSource(code, lang).functions.find((f) => f.name === name);
    if (!fn) return null;
    const args: Record<string, string> = {};
    for (const p of fn.params) {
      if (p.stl || (p.dims?.length ?? 0) > 1) return null;
      args[p.name] = p.dims ? '[5, 3, 8, 1, 9, 2]' : '6';
    }
    return args;
  } catch {
    return null;
  }
}

/** What the Playground can't run yet, as found by the programs above (listed in the kit's notes). */
export const NOT_SUPPORTED_YET = programs.filter((p) => p.playground).map((p) => p.id);

describe('picture checks on the complexity programs', () => {
  for (const [name, cases, defaultLang] of sets) {
    it(`${name}: every picture passes its checks`, () => {
      const problems: string[] = [];
      let checked = 0;
      for (const c of cases) {
        if (!c || typeof c.code !== 'string') continue;
        const lang: LangId = c.lang === 'c' ? 'c' : defaultLang;
        let program;
        try {
          program = parseSource(c.code, lang);
        } catch {
          continue; // code the Playground can't read: it says so, nothing is drawn
        }
        const entry = program.functions.some((f) => f.name === 'main') ? 'main' : (program.functions.at(-1)?.name ?? null);
        if (!entry) continue;
        const args = entry === 'main' ? {} : smallArgs(c.code, lang, entry);
        if (!args) continue;
        const r = run(c.code, { lang, entry, args, maxWork: 200_000 }) as unknown as RunInfo;
        if (r.error) continue; // an error is shown as an error, not drawn
        checked++;
        for (const p of pictureProblems(r, c.code, lang, entry, args)) problems.push(`${c.id}: ${p}`);
      }
      expect(problems).toEqual([]);
      expect(checked).toBeGreaterThan(0);
      if (process.env.CORPUS_COUNT) console.log(`${name}: ${checked} pictures checked`);
    });
  }
});
