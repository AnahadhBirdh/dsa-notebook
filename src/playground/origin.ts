// Where a playground (or "Explain my code") copy of some code came from: a lesson step (an editable
// copy of its code) or a practice question's solution. Gives the step's complexity targets, the
// reference to compare answers with, and how to test it.

import type { TargetInfo } from '../components/playground/ComplexityPanel';
import { loadLessons } from '../lib/loadLessons';
import { loadPractice } from '../lib/practice/load';
import { findStep } from '../lib/practice/steps';
import { runnableCode } from '../lib/runnableCode';
import { flattenSteps } from '../lib/steps';
import type { Problem, Step } from '../types/lesson';
import { langOfTag, type LangId } from '../lang';

export interface PlaygroundOrigin {
  lessonId: string;
  classNumber: number;
  stepNumber: number;
  stepTitle: string;
  code: string;
  /** "What it should be" for this step's code (docs/COMPLEXITY.md). */
  targets: TargetInfo | null;
  /** The copy starts from the runnable version (Extra) because the notes' code can't run as written. */
  runnableVersion: boolean;
  /** The code to compare answers with, and how to test (problem.reference or the notes' code). */
  reference: string;
  problem: Problem | null;
  /** Opened from a practice question's solution ("Open in Playground"). */
  practiceId?: string;
  /** The language of the code (a lesson's source.language: Class 6.5 is C). */
  lang: LangId;
  /** The step's Input box text (a whole program that reads with scanf). */
  stdin?: string;
}

/** A practice question's reference solution, opened in the playground (written for this app). */
export function practiceOrigin(id: string): PlaygroundOrigin | null {
  const q = loadPractice().byId.get(id);
  if (!q || q.kind !== 'code') return null;
  // the lesson step the question is based on first (for the Ask panel's context)
  const anchor = q.topics.map((t) => findStep(`${t.lesson}/${t.step}`)).find(Boolean);
  if (!anchor) return null;
  const spec = q.code;
  return {
    lessonId: anchor.lesson.id,
    classNumber: anchor.lesson.classNumber,
    stepNumber: anchor.number,
    stepTitle: `Practice: ${q.title}`,
    code: spec.reference,
    runnableVersion: false,
    targets: { classNumber: anchor.lesson.classNumber, stepNumber: anchor.number, time: { value: spec.target.time, source: 'extra' }, space: { value: spec.target.space, source: 'extra' } },
    reference: spec.reference,
    problem: { constraints: spec.constraints, tests: spec.tests, ...(spec.inputs ? { inputs: spec.inputs } : {}) },
    practiceId: q.id,
    lang: 'cpp',
  };
}

/** A lesson step ("class-03", "15") or a practice question ("practice", "c01-q6"). */
export function originFor(lessonId: string | undefined, stepNumber: string | undefined): PlaygroundOrigin | null {
  if (!lessonId || !stepNumber) return null;
  if (lessonId === 'practice') return practiceOrigin(stepNumber);
  const lesson = loadLessons().lessons.find((l) => l.id === lessonId);
  const flat = lesson ? flattenSteps(lesson)[Number(stepNumber) - 1] : undefined;
  if (!lesson || !flat?.step.code) return null;
  const step = flat.step;
  const code = step.code as NonNullable<typeof step.code>;
  // the runnable version when the notes' code is not valid C++ as written
  const runnable = runnableCode(step);
  const startCode = runnable.kind === 'runAs' ? runnable.code : code.content;
  return {
    lessonId: lesson.id,
    classNumber: lesson.classNumber,
    stepNumber: flat.number,
    stepTitle: step.title,
    code: startCode,
    runnableVersion: runnable.kind === 'runAs',
    targets: step.complexity ? { classNumber: lesson.classNumber, stepNumber: flat.number, ...step.complexity } : null,
    reference: step.problem?.reference ?? startCode,
    problem: step.problem ?? null,
    lang: langOfTag(code.language),
    ...(stdinOf(step) !== undefined ? { stdin: stdinOf(step) } : {}),
  };
}

/** A step's Input box text: its code-run's `stdin`, else its problem's. */
function stdinOf(step: Step): string | undefined {
  return (step.diagram.type === 'code-run' ? step.diagram.stdin : undefined) ?? step.problem?.stdin;
}
