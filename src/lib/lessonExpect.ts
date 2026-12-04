// The expected results written in a lesson file (docs/LESSON_FORMAT.md "Whole programs, input,
// expected results and call-stack boxes"): every `expectOutput`, `expectError`, `expectWarning`,
// `expectReturn` and `outputBefore` of a `code-run`, and a `problem`'s `stdin` / `expectOutput` /
// `tests[].expectOutput`, are RUN with the interpreter in the lesson's language. So a lesson can
// never claim an output the app does not produce. Used by `npm run check:lessons` and the tests.

import { langOfTag } from '../lang';
import { run, type RunResult } from '../playground/interpreter';
import type { Lesson, Step } from '../types/lesson';
import { argStrings, DIAGRAM_RUNAWAY, mapRunAsLines, usesRunAs } from './codeRun';

const lineOf = (message: string): number | null => {
  const m = /^Line (\d+)/.exec(message);
  return m ? Number(m[1]) : null;
};

const show = (s: string) => JSON.stringify(s);

/** The problems with one step's expectations (empty: all of them hold). */
export function checkStepExpectations(step: Step): string[] {
  const out: string[] = [];
  const d = step.diagram;
  const code = step.code;
  if (!code) return out;
  const lang = langOfTag(code.language);
  if (d.type === 'code-run') {
    const wants = d.expectOutput !== undefined || d.expectError || d.expectWarning || d.expectReturn !== undefined || d.outputBefore !== undefined;
    if (wants) {
      const entry = d.entry ?? undefined;
      const go = (source: string): RunResult => run(source, { entry, args: argStrings(d.args ?? d.scenarios?.[0]?.args), stdin: d.stdin ?? '', lang, runawayAt: DIAGRAM_RUNAWAY });
      const notes = go(code.content);
      const runAs = d.runAs ? go(d.runAs) : null;
      // the run whose results the diagram shows: the runnable copy when there is one and the notes' code can't run
      const shown = runAs && (notes.error || usesRunAs(d, notes)) ? runAs : notes;
      const toNotesLine = (line: number | null): number | null => {
        if (line === null || shown === notes || !d.runAs) return line;
        return mapRunAsLines(code.content, d.runAs)[line - 1] ?? null;
      };
      if (d.expectError) {
        const e = notes.error;
        if (!e) out.push(`expectError: the step's code ran without an error (it printed ${show(notes.output)})`);
        else {
          if (lineOf(e.message) !== d.expectError.line && e.line !== d.expectError.line) out.push(`expectError: the error is on line ${lineOf(e.message) ?? e.line}, not ${d.expectError.line} ("${e.message}")`);
          if (!`${e.message} ${e.compiler ?? ''}`.includes(d.expectError.text)) out.push(`expectError: the message "${e.message}" doesn't contain "${d.expectError.text}"`);
        }
        if (d.outputBefore !== undefined && notes.output !== d.outputBefore) out.push(`outputBefore: printed ${show(notes.output)}, the lesson says ${show(d.outputBefore)}`);
      } else if (notes.error && !runAs) out.push(`the step's code stops with an error: ${notes.error.message}`);
      if (d.expectOutput !== undefined) {
        const r = d.runAs ? (runAs as RunResult) : notes;
        if (r.error) out.push(`expectOutput: the ${d.runAs ? 'runnable copy' : "step's code"} stops with an error: ${r.error.message}`);
        else if (r.output !== d.expectOutput) out.push(`expectOutput: printed ${show(r.output)}, the lesson says ${show(d.expectOutput)}`);
      }
      if (d.expectWarning) {
        const w = d.expectWarning;
        const hit = shown.warnings.some((x) => x.includes(w.text) && toNotesLine(lineOf(x)) === w.line);
        if (!hit) out.push(`expectWarning: no warning containing "${w.text}" on line ${w.line} (warnings: ${shown.warnings.map((x) => `"${x}"`).join(', ') || 'none'})`);
      }
      if (d.expectReturn !== undefined) {
        const want = typeof d.expectReturn === 'boolean' ? (d.expectReturn ? 'true' : 'false') : String(d.expectReturn);
        if (shown.error) out.push(`expectReturn: the run stops with an error: ${shown.error.message}`);
        else if (shown.returnValue !== want) out.push(`expectReturn: returned ${shown.returnValue ?? 'nothing'}, the lesson says ${want}`);
      }
    }
  }
  const p = step.problem;
  if (p && (p.expectOutput !== undefined || p.tests?.some((t) => t.expectOutput !== undefined))) {
    const source = p.reference ?? (d.type === 'code-run' && d.runAs ? d.runAs : code.content);
    if (p.expectOutput !== undefined) {
      const r = run(source, { entry: 'main', stdin: p.stdin ?? '', lang, runawayAt: DIAGRAM_RUNAWAY });
      if (r.error) out.push(`problem.expectOutput: the program stops with an error: ${r.error.message}`);
      else if (r.output !== p.expectOutput) out.push(`problem.expectOutput: printed ${show(r.output)}, the lesson says ${show(p.expectOutput)}`);
    }
    (p.tests ?? []).forEach((t, k) => {
      if (t.expectOutput === undefined) return;
      const entry = d.type === 'code-run' && d.entry && d.entry !== 'main' ? d.entry : undefined;
      const r = run(source, { entry, args: argStrings(t.args), lang, runawayAt: DIAGRAM_RUNAWAY });
      if (r.error) out.push(`problem.tests[${k}]: stops with an error: ${r.error.message}`);
      else if (r.output !== t.expectOutput) out.push(`problem.tests[${k}].expectOutput: printed ${show(r.output)}, the lesson says ${show(t.expectOutput)}`);
    });
  }
  return out;
}

/** Every expectation of a lesson: "step fn-void: expectOutput: …". */
export function checkLessonExpectations(lesson: Lesson): string[] {
  return lesson.sections.flatMap((s) => s.steps.flatMap((step) => checkStepExpectations(step).map((x) => `step ${step.id}: ${x}`)));
}
