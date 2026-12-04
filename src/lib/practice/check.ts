// The deep checks of `npm run check:practice` (docs/PRACTICE.md "Validation"): shapes, unique ids,
// topics that exist, and the checks that RUN code:
//   output  running `code` with `args` prints exactly `answer`
//   code    the reference passes all its tests; the starter compiles; the analyzer gives the
//           reference exactly the target time (so TLE verdicts are right)
// Pure (no file access): the script and the unit test pass the files in.

import { letterOf } from '../../analysis/measure';
import { analyzeSource } from '../../analysis/analyze';
import { cxEqual, formatCx, parseCx, renameVars } from '../../analysis/cx';
import { run } from '../../playground/interpreter';
import { outputRunOptions } from './outputRun';
import { parseProgram } from '../../playground/parser';
import type { Lesson } from '../../types/lesson';
import type { CodeSpec, PracticeFile, PracticeValue } from '../../types/practice';
import { validatePracticeData } from './schema';

/** Interpreter versions this app supports. */
export const SUPPORTED_VERSIONS = new Set(['v1', 'v2-arrays']);

export interface BankReport {
  files: { name: string; lesson: string; questions: number; code: number }[];
  errors: string[];
}

/** The text the interpreter shows for a value ("true", "15", "-1"). */
export const valueText = (v: PracticeValue) => (typeof v === 'boolean' ? (v ? 'true' : 'false') : Array.isArray(v) ? JSON.stringify(v) : String(v));

export function runTest(code: string, spec: CodeSpec, args: Record<string, PracticeValue>) {
  return run(code, { entry: spec.entry, args: args as Record<string, number | string | boolean | number[] | number[][]>, maxWork: 50_000_000 });
}

export function checkBank(files: { name: string; data: unknown }[], lessons: Lesson[]): BankReport {
  const errors: string[] = [];
  const report: BankReport = { files: [], errors };
  const ids = new Map<string, string>();
  const steps = new Set(lessons.flatMap((l) => l.sections.flatMap((s) => s.steps.map((st) => `${l.id}/${st.id}`))));
  const lessonIds = new Set(lessons.map((l) => l.id));
  for (const { name, data } of files) {
    const r = validatePracticeData(data);
    if (!r.ok) {
      errors.push(...r.errors.map((e) => `${name}: ${e}`));
      continue;
    }
    const file: PracticeFile = r.file;
    if (`${file.lesson}.json` !== name) errors.push(`${name}: "lesson" is ${file.lesson}, but the file name says ${name.replace(/\.json$/, '')}`);
    if (!lessonIds.has(file.lesson)) errors.push(`${name}: there is no lesson "${file.lesson}"`);
    report.files.push({ name, lesson: file.lesson, questions: file.questions.length, code: file.questions.filter((q) => q.kind === 'code').length });
    for (const q of file.questions) {
      const where = `${name} ${q.id}`;
      if (ids.has(q.id)) errors.push(`${where}: the id is also used in ${ids.get(q.id)}`);
      ids.set(q.id, name);
      for (const t of q.topics) if (!steps.has(`${t.lesson}/${t.step}`)) errors.push(`${where}: topic ${t.lesson} › ${t.step} is not a lesson step`);
      if (q.kind === 'output') {
        const out = run(q.code, { ...outputRunOptions(q.code), args: (q.args ?? {}) as Record<string, number>, maxWork: 5_000_000 });
        if (out.error) errors.push(`${where}: the code stops with an error: ${out.error.message}`);
        else if (out.output.replace(/\n$/, '') !== q.answer.replace(/\n$/, '')) errors.push(`${where}: the code prints ${JSON.stringify(out.output)}, the answer says ${JSON.stringify(q.answer)}`);
      }
      if (q.kind === 'code') errors.push(...checkCode(where, q.code));
    }
  }
  return report;
}

function checkCode(where: string, spec: CodeSpec): string[] {
  const errors: string[] = [];
  if (!SUPPORTED_VERSIONS.has(spec.requires ?? 'v1')) return errors; // "coming soon" in the app
  try {
    parseProgram(spec.starter);
  } catch (e) {
    errors.push(`${where}: the starter doesn't compile: ${(e as Error).message}`);
  }
  const first = spec.tests[0];
  if (first) {
    const s = runTest(spec.starter, spec, first.args);
    if (s.error && ['syntax', 'name', 'type', 'unsupported'].includes(s.error.kind)) errors.push(`${where}: the starter doesn't compile: ${s.error.message}`);
  }
  spec.tests.forEach((t, k) => {
    const r = runTest(spec.reference, spec, t.args);
    if (r.error) errors.push(`${where}: the reference stops on test ${k + 1}: ${r.error.message}`);
    else if (r.returnValue !== valueText(t.expect)) errors.push(`${where}: the reference returns ${r.returnValue} on test ${k + 1}, expected ${valueText(t.expect)}`);
  });
  const target = parseCx(spec.target.time);
  if (!target) errors.push(`${where}: the target time "${spec.target.time}" can't be read`);
  else {
    const a = analyzeSource(spec.reference, spec.entry, {}, spec.inputs ?? {});
    // the target is written with the parameters' names (O(min(a, b))): compare in the analyzer's letters
    const program = parseProgram(spec.reference);
    const inLetters = renameVars(target, (v) => (spec.params.some((p) => p.name === v) ? letterOf(program, spec.entry, v) : v));
    if (!a.time.cx || !cxEqual(a.time.cx, inLetters)) errors.push(`${where}: the analyzer gives the reference ${a.time.cx ? formatCx(a.time.cx) : `"${a.time.text}"`} (${a.time.detail}), the target is ${spec.target.time}`);
  }
  return errors;
}
