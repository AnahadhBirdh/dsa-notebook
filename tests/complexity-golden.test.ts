// The golden complexity suite (docs/COMPLEXITY.md): the referee for the analyzer.
//   tests/complexity-golden.json  programs with their known worst-case time and auxiliary space
//   + every lesson code step that has a `complexity` target
// A case is "exact" when time and space both equal the expected answer; "unknown" when the analyzer
// says "Can't determine" (allowed only where the case says allowUnknown); anything else is WRONG.
// Zero wrong is a release requirement: this file runs as part of `npm run build`.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { analyzeSource, type Part } from '../src/analysis/analyze';
import { cxEqual, formatCx, parseCx } from '../src/analysis/cx';
import type { Poly } from '../src/analysis/poly';
import { bytesText } from '../src/analysis/static';
import { evaluate } from '../src/lib/mathExpr';
import { runnableCode } from '../src/lib/runnableCode';
import type { Lesson } from '../src/types/lesson';
import { langOfTag, type LangId } from '../src/lang';

/** Interpreter versions this build supports (docs/COMPLEXITY.md, "Growing with the course"). */
const SUPPORTED = new Set(['v1', 'v2-arrays', 'v4-stl']);
/** The only reason a case may be skipped: it needs an interpreter version not built yet. */
const NOT_BUILT = new Set(['v3-strings', 'v5-pointers']);

/**
 * Lesson steps whose notes' code is not valid C++ as written. They still run, and must be judged
 * for what the code really does (the analyzer must say so, never give a complexity):
 *   class-06 step 3   `i<=10^5` is `(i<=10)^5` in C++, never 0: the loop never stops (the step's own
 *                     Extra says so)
 *   class-06 step 15  two arrays named `ar` in one scope: a compile error
 */
const NOTES_AS_WRITTEN: Record<string, { infinite: true } | { error: string }> = {
  'class-06 step 3': { infinite: true },
  'class-06 step 15': { error: 'Line 5: `ar` is already declared on line 2' },
};

/**
 * Lesson steps where "Can't determine" is the honest answer (never a guess, CLAUDE.md): the
 * analyzer's patterns can't prove the time, and the case may stay unknown. Space must still be
 * exact, and a wrong verdict still fails.
 *   class-08 step 14  sumTillSingle: the outer `while(N>9)` sets N to its digit sum (N=s), which
 *                     no loop pattern covers; the target O(log₁₀N) is Extra, not the notes
 */
const LESSON_UNKNOWN_OK: Record<string, string> = {
  'class-08 step 14': 'sumTillSingle: N becomes its digit sum each round',
};

interface GoldenCase {
  id: string;
  code: string;
  time: string;
  auxSpace: string;
  entry?: string;
  requires?: string;
  allowUnknown?: boolean;
  why?: string;
  /** Input generators for arrays / data parameters (docs/COMPLEXITY.md, "Inputs"). */
  inputs?: Record<string, string[]>;
  /** The byte formulas like the notes ("4", "4N + 12"): when given, the analyzer's must be equal. */
  auxBytes?: string;
  totalBytes?: string;
  /** Made from a lesson step (its code as the notes wrote it). */
  fromLesson?: boolean;
  /** The lesson's language (Class 6.5 is C). */
  lang?: LangId;
}

/** "4N + 12" → a function of N (via the formula language: 4*N + 12). */
function bytesFormula(text: string): (n: number) => number {
  const expr = text.replace(/\s*B$/, '').replace(/(\d)\s*([NM])/g, '$1*$2').replace(/²/g, '^2').replace(/³/g, '^3');
  return (n) => evaluate(expr, n);
}

/** A polynomial of the analyzer at N (one size letter). */
function polyAt(p: Poly, n: number): number {
  return p.reduce((sum, t) => sum + t.c * Object.values(t.pow).reduce((m, k) => m * n ** k, 1), 0);
}

/** "" when the analyzer's bytes equal the expected formula for N = 1 … 30, else what differs. */
function bytesMismatch(label: string, want: string | undefined, got: Poly | null | undefined): string {
  if (want === undefined) return '';
  if (!got) return `${label}: expected ${want}, the analyzer gave none`;
  const f = bytesFormula(want);
  for (let n = 1; n <= 30; n++) if (Math.abs(f(n) - polyAt(got, n)) > 1e-9) return `${label}: expected ${want}, the analyzer says ${bytesText(got)}`;
  return '';
}

const golden = JSON.parse(readFileSync(join(process.cwd(), 'tests', 'complexity-golden.json'), 'utf8')) as { cases: GoldenCase[] };

// Every lesson code step with a `complexity` target is a golden case too.
const lessonDir = join(process.cwd(), 'src', 'lessons');
const lessonCases: GoldenCase[] = readdirSync(lessonDir)
  .filter((f) => f.endsWith('.json'))
  .flatMap((f) => {
    const lesson = JSON.parse(readFileSync(join(lessonDir, f), 'utf8')) as Lesson;
    return lesson.sections
      .flatMap((s) => s.steps)
      .flatMap((step, k) =>
        step.code && step.complexity
          ? [
              (() => {
                // the runnable version when the notes' code is not valid C++ as written; code that
                // needs a later interpreter version (arrays) is skipped until that version exists
                const r = runnableCode(step);
                const code = r.kind === 'coming-soon' || r.kind === 'template' ? step.code.content : (step.problem?.reference ?? r.code);
                return {
                  id: `${lesson.id} step ${k + 1}`,
                  code,
                  time: step.complexity.time.value,
                  auxSpace: step.complexity.space.value,
                  fromLesson: true,
                  lang: langOfTag(step.code.language),
                  ...(LESSON_UNKNOWN_OK[`${lesson.id} step ${k + 1}`] ? { allowUnknown: true, why: LESSON_UNKNOWN_OK[`${lesson.id} step ${k + 1}`] } : {}),
                  ...(step.problem?.inputs ? { inputs: step.problem.inputs } : {}),
                  ...(r.kind === 'coming-soon' ? { requires: `later (${r.reason})` } : {}),
                };
              })(),
            ]
          : [],
      );
  });

const cases = [...golden.cases, ...lessonCases];
type Outcome = 'exact' | 'unknown' | 'wrong' | 'skipped';
const results: { id: string; outcome: Outcome; note: string }[] = [];

function judge(part: Part, expected: string): 'exact' | 'unknown' | 'wrong' {
  // "INFINITE": passes only when the analyzer reports an infinite loop (never a complexity).
  if (expected === 'INFINITE') return part.status === 'infinite' ? 'exact' : part.cx === null ? 'unknown' : 'wrong';
  // the notes may write the size as the parameter's own name (O(n) for fact(int n)): its letter is N
  const want = parseCx(expected.replace(/\b([nm])\b/g, (x) => x.toUpperCase()));
  if (!want) throw new Error(`the expected answer "${expected}" can't be read`);
  if (part.cx === null) return 'unknown';
  return cxEqual(part.cx, want) ? 'exact' : 'wrong';
}

describe('golden complexity suite', () => {
  it('has the cases', () => {
    expect(golden.cases.length).toBeGreaterThanOrEqual(52);
    expect(lessonCases.length).toBeGreaterThan(0);
  });

  it.each(cases.map((c) => [c.id, c] as const))('%s', { timeout: 60_000 }, (_id, c) => {
    if (!SUPPORTED.has(c.requires ?? 'v1')) {
      // skipped ONLY for a version we haven't built; a lesson step's "later (arrays…)" must not hide here
      expect(NOT_BUILT.has(c.requires ?? ''), `${c.id}: skipped for "${c.requires}", which is not an unbuilt version`).toBe(true);
      results.push({ id: c.id, outcome: 'skipped', note: `needs ${c.requires}` });
      return;
    }
    const analysis = analyzeSource(c.code, c.entry, {}, c.inputs ?? {}, c.lang ?? 'cpp');
    // A lesson step whose notes' code isn't valid C++ as written: judged on what the code really does
    const asWritten = NOTES_AS_WRITTEN[c.id];
    if (asWritten) {
      const ok = 'infinite' in asWritten ? analysis.time.status === 'infinite' && analysis.time.cx === null : analysis.error?.message === asWritten.error && analysis.time.cx === null;
      const note = 'infinite' in asWritten ? `the notes' code never stops in C++: analyzer says "${analysis.time.text}"` : `the notes' code doesn't compile in C++: analyzer says "${analysis.error?.message ?? analysis.time.text}"`;
      results.push({ id: c.id, outcome: ok ? 'exact' : 'wrong', note });
      expect(ok, `${c.id}: ${note}`).toBe(true);
      return;
    }
    expect(c.fromLesson && analysis.error && analysis.error.kind !== 'runaway', `${c.id}: the code doesn't run (${analysis.error?.message}); add it to NOTES_AS_WRITTEN only if the notes' code is really invalid`).toBeFalsy();
    const time = judge(analysis.time, c.time);
    const space = judge(analysis.space, c.auxSpace);
    const bytes = [bytesMismatch('auxiliary bytes', c.auxBytes, analysis.staticResult?.spaceBreakdown?.aux), bytesMismatch('total bytes', c.totalBytes, analysis.staticResult?.spaceBreakdown?.total)].filter(Boolean);
    const outcome: Outcome = time === 'wrong' || space === 'wrong' || bytes.length > 0 ? 'wrong' : time === 'exact' && space === 'exact' ? 'exact' : 'unknown';
    const note = `${bytes.length ? `${bytes.join('; ')} · ` : ''}time ${analysis.time.cx ? formatCx(analysis.time.cx) : '?'} (want ${c.time}) · space ${analysis.space.cx ? formatCx(analysis.space.cx) : '?'} (want ${c.auxSpace})`;
    results.push({ id: c.id, outcome, note });
    // A confident wrong verdict fails the build.
    expect(outcome, `${c.id}: ${note}`).not.toBe('wrong');
    // "Can't determine" is only accepted where the case allows it (target: every v1 case exact).
    if (outcome === 'unknown') expect(c.allowUnknown, `${c.id}: unknown but not allowed (${analysis.time.detail})`).toBe(true);
  });

  afterAll(() => {
    const count = (o: Outcome) => results.filter((r) => r.outcome === o).length;
    const line = `Golden suite: ${count('exact')} exact, ${count('unknown')} unknown, ${count('wrong')} wrong, ${count('skipped')} skipped · ${golden.cases.length} golden cases + ${lessonCases.length} lesson steps`;
    // straight to the terminal (Vitest hides console output of passing tests)
    const details = results.filter((x) => x.outcome !== 'exact').map((r) => `  ${r.outcome.toUpperCase()} ${r.id}: ${r.note}`);
    process.stdout.write(`\n${line}\n${details.join('\n')}${details.length ? '\n' : ''}`);
  });
});
