// The code of a step that can run in the playground (docs/PLAYGROUND.md, "Growing with the course"):
// the notes' code, or the diagram's runnable version (runAs) when the notes' code is not valid C++ as
// written. Code that needs a later interpreter version (arrays…) can't run yet: "coming soon".

import { langOfTag, parseSource } from '../lang';
import { PlaygroundError } from '../playground/errors';
import type { Step } from '../types/lesson';

export type Runnable = { kind: 'notes' | 'runAs'; code: string } | { kind: 'coming-soon'; reason: string } | { kind: 'template' };

export function runnableCode(step: Step): Runnable {
  if (!step.code) return { kind: 'coming-soon', reason: 'no code' };
  const runAs = step.diagram.type === 'code-run' ? step.diagram.runAs : undefined;
  if (runAs) return { kind: 'runAs', code: runAs };
  try {
    parseSource(step.code.content, langOfTag(step.code.language));
    return { kind: 'notes', code: step.code.content };
  } catch (e) {
    if (e instanceof PlaygroundError && e.kind === 'unsupported') {
      return { kind: 'coming-soon', reason: e.message.replace(/^Line \d+(, col \d+)?: Not supported in the playground yet: /, '') };
    }
    // not a program at all (a syntax template like `out_type fname(datatype inp1, …)`): nothing to run
    if (e instanceof PlaygroundError && e.kind === 'syntax' && step.diagram.type !== 'code-run') return { kind: 'template' };
    return { kind: 'notes', code: step.code.content };
  }
}
