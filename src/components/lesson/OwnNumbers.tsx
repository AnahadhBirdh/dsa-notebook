// "Change the numbers" for steps without code (src/lib/ownNumbers.ts): the same box as the code
// steps' Try it (TryIt.tsx, same styles): − / + or type a number, the diagram re-runs on a copy of
// the step with it, "Back to the notes" restores the notes' version. Tables of examples get the
// student's number as an extra highlighted row on top.
import { useMemo, useState } from 'react';
import { buildOwn, changeOne, recipeFor, type OwnInput, type OwnValues } from '../../lib/ownNumbers';
import type { Step } from '../../types/lesson';
import type { TryState } from './TryIt';
import { OwnStepper } from './OwnStepper';

const NONE: TryState = { step: null, key: 'notes', panel: null };

interface Run { label: string; result: string }

export function useOwnNumbers(lessonId: string | undefined, step: Step | undefined): TryState {
  const recipe = recipeFor(lessonId, step);
  const id = `${lessonId ?? ''}/${step?.id ?? ''}`;
  const [state, setState] = useState<{ id: string; values: OwnValues; log: Run[]; error: string }>({ id, values: {}, log: [], error: '' });
  const fresh = state.id === id ? state : { id, values: {}, log: [], error: '' };
  if (fresh !== state) setState(fresh);
  const { values, log, error } = fresh;
  const patch = (p: Partial<typeof fresh>) => setState((s) => ({ ...(s.id === id ? s : fresh), ...p }));

  const notes = useMemo(() => (recipe && step ? buildOwn(recipe, step, {}) : null), [recipe, step]);
  const changed = Object.keys(values).length > 0;
  const own = useMemo(() => (recipe && step && changed ? buildOwn(recipe, step, values) : null), [recipe, step, values, changed]);

  if (!recipe || !step) return NONE;
  const describe = (v: OwnValues) => recipe.inputs.map((i) => `${i.name} = ${v[i.id] ?? i.value}`).join(', ');

  function set(input: OwnInput, value: number) {
    if (!recipe || !step || !Number.isInteger(value)) return;
    const next = changeOne(recipe, values, input.id, value);
    if (Object.keys(next).length === 0) {
      patch({ values: next, error: '' });
      return;
    }
    const built = buildOwn(recipe, step, next);
    if ('error' in built) {
      patch({ error: built.error });
      return;
    }
    const label = describe(next);
    patch({ error: '', values: next, log: [{ label, result: built.result }, ...log.filter((r) => r.label !== label)].slice(0, 6) });
  }

  const now = own && 'step' in own ? own : null;
  const notesResult = notes && 'result' in notes ? notes.result : '';
  const panel = (
    <section className="try" aria-label="Change the numbers">
      <p className="try__title">
        CHANGE THE NUMBERS <span>· {recipe.kind === 'row' ? 'your example is added to the table' : 'the animation re-runs with them'}</span>
      </p>
      <div className="try__knobs">
        {recipe.inputs.map((input) => (
          <OwnStepper key={input.id} input={input} value={values[input.id] ?? input.value} onSet={(v) => set(input, v)} />
        ))}
      </div>
      <div className="try__result" aria-live="polite">
        <span>→ <b>{now ? now.result : notesResult}</b></span>
        {now && <span className="try__was">notes: {notesResult}</span>}
        {changed && <button type="button" className="try__link" onClick={() => patch({ values: {}, error: '' })}>Back to the notes</button>}
      </div>
      {error && <p className="try__error" role="alert">{error}</p>}
      {log.length > 1 && (
        <ol className="try__log" aria-label="Your last runs">
          {log.map((r, i) => <li key={r.label} className={i === 0 ? 'is-latest' : undefined}><span>{r.label}</span><b>{r.result}</b></li>)}
        </ol>
      )}
    </section>
  );
  return { step: now ? now.step : null, key: now ? `own:${JSON.stringify(values)}` : 'notes', panel };
}
