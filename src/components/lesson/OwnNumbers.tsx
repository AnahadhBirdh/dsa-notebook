// "Change the numbers" for steps without code: the same box as the code steps' Try it (TryIt.tsx,
// same styles): − / + or type a number (or pick from a list), and the step re-runs on a copy with
// it; "Back to the notes" restores the notes' version.
//   useOwnNumbers:   the step's diagram (src/lib/ownNumbers.ts); tables of examples get the
//                    student's number as an extra highlighted row on top
//   useSceneNumbers: the step's See it scene (src/lib/sceneNumbers.ts)
import { useMemo, useState, type ReactNode } from 'react';
import { learnStep } from '../../lib/learn';
import { buildOwn, changeOne, recipeFor, type OwnInput, type OwnValues, type Recipe } from '../../lib/ownNumbers';
import { buildScene, SCENE_RECIPES } from '../../lib/sceneNumbers';
import type { Scene } from '../../scenes/types';
import type { Step } from '../../types/lesson';
import type { TryState } from './TryIt';
import { NumbersBox, type Run } from './OwnStepper';

const NONE: TryState = { step: null, key: 'notes', panel: null };

type Built = { result: string } | { error: string };

/** The values the student changed for this step (reset when the step changes), with a short log. */
function useValues(id: string) {
  const [state, setState] = useState<{ id: string; values: OwnValues; log: Run[]; error: string }>({ id, values: {}, log: [], error: '' });
  const fresh = state.id === id ? state : { id, values: {}, log: [], error: '' };
  if (fresh !== state) setState(fresh);
  const patch = (p: Partial<typeof fresh>) => setState((s) => ({ ...(s.id === id ? s : fresh), ...p }));
  return { ...fresh, patch };
}

const describe = (inputs: OwnInput[], v: OwnValues) =>
  inputs.map((i) => `${i.name} = ${i.options ? i.options[v[i.id] ?? i.value] : (v[i.id] ?? i.value)}`).join(', ');

/** Sets one input: keeps the others sensible, re-builds, logs the run or shows the problem. */
function setter(r: Pick<Recipe, 'inputs' | 'adjust'>, s: ReturnType<typeof useValues>, build: (v: OwnValues) => Built) {
  return (input: OwnInput, value: number) => {
    if (!Number.isInteger(value)) return;
    const next = changeOne(r as Recipe, s.values, input.id, value);
    if (Object.keys(next).length === 0) {
      s.patch({ values: next, error: '' });
      return;
    }
    const built = build(next);
    if ('error' in built) {
      s.patch({ error: built.error });
      return;
    }
    const label = describe(r.inputs, next);
    s.patch({ error: '', values: next, log: [{ label, result: built.result }, ...s.log.filter((x) => x.label !== label)].slice(0, 6) });
  };
}

export function useOwnNumbers(lessonId: string | undefined, step: Step | undefined): TryState {
  const recipe = recipeFor(lessonId, step);
  const s = useValues(`${lessonId ?? ''}/${step?.id ?? ''}`);
  const changed = Object.keys(s.values).length > 0;
  const notes = useMemo(() => (recipe && step ? buildOwn(recipe, step, {}) : null), [recipe, step]);
  const own = useMemo(() => (recipe && step && changed ? buildOwn(recipe, step, s.values) : null), [recipe, step, s.values, changed]);
  if (!recipe || !step) return NONE;

  const now = own && 'step' in own ? own : null;
  const panel = (
    <NumbersBox
      inputs={recipe.inputs}
      values={s.values}
      title={recipe.kind === 'row' ? 'your example is added to the table' : 'the animation re-runs with them'}
      result={now ? now.result : null}
      notesResult={notes && 'result' in notes ? notes.result : ''}
      error={s.error}
      log={s.log}
      onSet={setter(recipe, s, (v) => buildOwn(recipe, step, v))}
      onReset={() => s.patch({ values: {}, error: '' })}
    />
  );
  return { step: now ? now.step : null, key: now ? `own:${JSON.stringify(s.values)}` : 'notes', panel };
}

export interface SceneTry {
  /** The student's scene (null: the notes' scene). */
  scene: Scene | null;
  key: string;
  panel: ReactNode;
}

export function useSceneNumbers(lessonId: string | undefined, step: Step | undefined): SceneTry {
  const key = `${lessonId ?? ''}/${step?.id ?? ''}`;
  const recipe = step && !step.code ? SCENE_RECIPES[key] : undefined;
  const notesScene = lessonId && step ? learnStep(lessonId, step.id)?.scene ?? null : null;
  const s = useValues(key);
  const changed = Object.keys(s.values).length > 0;
  const notes = useMemo(() => (recipe && notesScene ? buildScene(recipe, notesScene, {}) : null), [recipe, notesScene]);
  const own = useMemo(() => (recipe && notesScene && changed ? buildScene(recipe, notesScene, s.values) : null), [recipe, notesScene, s.values, changed]);
  if (!recipe || !notesScene) return { scene: null, key: 'notes', panel: null };

  const now = own && 'scene' in own ? own : null;
  const panel = (
    <NumbersBox
      inputs={recipe.inputs}
      values={s.values}
      title="the See it scene re-runs with them"
      result={now ? now.result : null}
      notesResult={notes && 'result' in notes ? notes.result : ''}
      error={s.error}
      log={s.log}
      onSet={setter(recipe, s, (v) => buildScene(recipe, notesScene, v))}
      onReset={() => s.patch({ values: {}, error: '' })}
    />
  );
  return { scene: now ? now.scene : null, key: now ? `scene:${JSON.stringify(s.values)}` : 'notes', panel };
}
