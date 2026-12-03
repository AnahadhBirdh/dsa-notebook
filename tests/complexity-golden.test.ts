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

/** Interpreter versions this build supports (docs/COMPLEXITY.md, "Growing with the course"). */
const SUPPORTED = new Set(['v1', 'v2-arrays']);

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
                const code = r.kind === 'coming-soon' ? step.code.content : (step.problem?.reference ?? r.code);
                return {
                  id: `${lesson.id} step ${k + 1}`,
                  code,
                  time: step.complexity.time.value,
                  auxSpace: step.complexity.space.value,
                  fromLesson: true,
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
  const want = parseCx(expected);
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
      results.push({ id: c.id, outcome: 'skipped', note: `needs ${c.requires}` });
      return;
    }
    const analysis = analyzeSource(c.code, c.entry, {}, c.inputs ?? {});
    // A lesson step whose notes' code isn't valid C++ as written and has no runnable version
    // (Class 6: `i<=10^5` is `(i<=10)^5` in C++, never false; two arrays named `ar`): nothing to
    // judge. The same programs, written as valid C++, are cases in complexity-golden.json.
    const notValid = c.fromLesson && analysis.error && (analysis.error.kind === 'name' || (analysis.error.kind === 'runaway' && c.time !== 'INFINITE'));
    if (notValid) {
      results.push({ id: c.id, outcome: 'skipped', note: `the notes' code doesn't run as written in C++: ${analysis.error?.message}` });
      return;
    }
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
