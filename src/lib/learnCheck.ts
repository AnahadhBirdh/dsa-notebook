// `npm run check:learn` (docs/LEARN_MODE.md "Validation"): the learn layer of every lesson.
//   files      the lesson exists, every step id exists, every concept id has a page
//   scenes     a known kind, valid params, every `do` an action of the kind, every `at` an anchor,
//              every {placeholder} in the kind's state, checkpoints with a valid `correct` and a
//              `replayFrom` before them, no silent beats
//   memory     for N = 1 … 30 the scene's aux / total bytes equal the step's space-tally totals
// Pure: the script and the tests pass the files in.

import { evaluate } from './mathExpr';
import { KINDS, placeholdersIn, runScene } from '../scenes/engine';
import { checkTryIt } from '../scenes/machine/machine';
import type { MemoryItem } from '../scenes/memory/machine';
import { COMMON_ACTIONS, type Scene } from '../scenes/types';
import type { Lesson } from '../types/lesson';

export interface LearnStep {
  concepts?: string[];
  scene?: Scene;
}

export interface LearnFile {
  schemaVersion: 1;
  lesson: string;
  steps: Record<string, LearnStep>;
}

export function checkScene(scene: Scene, where: string): string[] {
  const out: string[] = [];
  const spec = KINDS[scene.kind];
  if (!spec) return [`${where}: unknown scene kind "${scene.kind}" (known: ${Object.keys(KINDS).join(', ')})`];
  out.push(...spec.checkParams(scene.params ?? {}).map((x) => `${where}: params: ${x}`));
  if (!Array.isArray(scene.beats) || scene.beats.length === 0) return [...out, `${where}: a scene needs beats`];
  if (out.length) return out;
  let states;
  try {
    states = runScene(scene).states;
  } catch (e) {
    return [`${where}: the state machine failed: ${(e as Error).message}`];
  }
  const actions = [...COMMON_ACTIONS, ...spec.actions];
  scene.beats.forEach((b, k) => {
    const at = `${where} beat ${k}`;
    if (!actions.includes(b.do)) out.push(`${at}: "${b.do}" is not an action of ${scene.kind} (${actions.join(', ')})`);
    if (b.at !== undefined && !spec.anchors.some((a) => (typeof a === 'string' ? a === b.at : a.test(b.at as string)))) out.push(`${at}: "${b.at}" is not an anchor of ${scene.kind}`);
    if (!b.say && !b.checkpoint) out.push(`${at}: a silent beat (no say, no checkpoint)`);
    const state = states[k] ?? {};
    for (const name of placeholdersIn(b.say ?? '')) if (!(name in state)) out.push(`${at}: {${name}} is not in the ${scene.kind} state`);
    if (b.checkpoint) {
      const c = b.checkpoint;
      if (!Array.isArray(c.options) || c.options.length < 2) out.push(`${at}: a checkpoint needs at least 2 options`);
      else if (!Number.isInteger(c.correct) || c.correct < 0 || c.correct >= c.options.length) out.push(`${at}: checkpoint correct ${c.correct} is not an option`);
      if (!Number.isInteger(c.replayFrom) || c.replayFrom < 0 || c.replayFrom >= k) out.push(`${at}: replayFrom ${c.replayFrom} must be before the checkpoint (beat ${k})`);
      if (!c.q || !c.why) out.push(`${at}: a checkpoint needs q and why`);
    }
    if (b.do === 'tryIt') out.push(...checkTryIt(b.args ?? {}).map((x) => `${at}: ${x}`));
  });
  return out;
}

/** A memory scene and the step's space-tally agree for N = 1 … 30 (aux, and total when given). */
export function checkMemoryAgainstTally(scene: Scene, lessonStep: Lesson['sections'][number]['steps'][number] | undefined, where: string): string[] {
  if (scene.kind !== 'memory' || !lessonStep || lessonStep.diagram.type !== 'space-tally') return [];
  const tally = lessonStep.diagram;
  const items = scene.params.items as MemoryItem[];
  for (let n = 1; n <= 30; n++) {
    const sum = (kinds: string[]) => items.filter((it) => kinds.includes(it.kind)).reduce((s, it) => s + evaluate(it.bytes, n), 0);
    const aux = sum(['aux']);
    if (Math.abs(aux - evaluate(tally.aux.expr, n)) > 1e-9) return [`${where}: memory aux ${aux} B ≠ space-tally ${tally.aux.expr} at N = ${n}`];
    if (tally.total && Math.abs(sum(['input', 'output', 'aux']) - evaluate(tally.total.expr, n)) > 1e-9) return [`${where}: memory total ≠ space-tally ${tally.total.expr} at N = ${n}`];
  }
  return [];
}

export function checkLearn(files: Record<string, unknown>, lessons: Lesson[], conceptIds: Set<string>): string[] {
  const out: string[] = [];
  for (const [name, raw] of Object.entries(files)) {
    const f = raw as LearnFile;
    if (f.schemaVersion !== 1) out.push(`${name}: schemaVersion must be 1`);
    const lesson = lessons.find((l) => l.id === f.lesson);
    if (!lesson) {
      out.push(`${name}: lesson "${f.lesson}" does not exist`);
      continue;
    }
    const steps = lesson.sections.flatMap((s) => s.steps);
    for (const [stepId, entry] of Object.entries(f.steps ?? {})) {
      const where = `${name} ${stepId}`;
      const step = steps.find((s) => s.id === stepId);
      if (!step) out.push(`${where}: step "${stepId}" is not in ${f.lesson}`);
      for (const c of entry.concepts ?? []) if (!conceptIds.has(c)) out.push(`${where}: concept "${c}" has no page (src/concepts/${c}.md)`);
      if (entry.scene) {
        out.push(...checkScene(entry.scene, where));
        out.push(...checkMemoryAgainstTally(entry.scene, step, where));
      }
    }
  }
  return out;
}
