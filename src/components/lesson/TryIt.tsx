// "Change the numbers" (src/lib/tryIt.ts) in the lesson's Code card: − / + for every input that
// changes the work and every loop limit written in the code; the animation re-runs on a copy of the
// step, the counters show the new count, and a short log keeps the last runs. The notes' code is
// never changed; "Back to the notes" restores it.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { apply, knobsOf, MAX_COUNT, measure, withN, type Knob, type KnobValues, type Measure } from '../../lib/tryIt';
import type { Step } from '../../types/lesson';

export interface TryState {
  /** The step to draw (null: the notes' step). */
  step: Step | null;
  /** Re-mount key for the diagram. */
  key: string;
  panel: ReactNode;
}

interface Run { label: string; m: Measure }

const say = (m: Measure) => (m.count === null ? m.message ?? '—' : `${m.count} ${m.unit === 'bytes' ? 'B' : m.unit}${m.result ? ` · ${m.result}` : ''}`);
const labelOf = (k: Knob) => (k.kind === 'input' ? k.name : `${k.before}${k.after ? '…' : ''}`.trim());

const NONE = { step: null, key: 'notes', panel: null } as const;

/** Called on every render of the lesson (hooks first); `step` undefined while the step loads. */
export function useTryIt(step: Step | undefined): TryState {
  const id = step?.id ?? '';
  // everything resets when the step changes
  const [state, setState] = useState<{ id: string; usedN: boolean; values: KnobValues; log: Run[]; error: string }>({ id, usedN: false, values: {}, log: [], error: '' });
  const fresh = state.id === id ? state : { id, usedN: false, values: {}, log: [], error: '' };
  if (fresh !== state) setState(fresh);
  const { usedN, values, log, error } = fresh;
  const patch = (p: Partial<typeof fresh>) => setState((s) => ({ ...(s.id === id ? s : fresh), ...p }));
  const swapped = useMemo(() => (step && usedN ? withN(step, knobsOf(step)) : null), [step, usedN]);
  const base = swapped?.step ?? step;
  // working out the controls runs the step a few dozen times: a moment after the step has drawn and
  // settled (a question pop-up places itself first), never while it opens
  const [found, setFound] = useState<{ base: Step; knobs: Knob[] } | null>(null);
  useEffect(() => {
    if (!base) return;
    let live = true;
    const run = () => { if (live) setFound({ base, knobs: knobsOf(base) }); };
    const handle = window.setTimeout(run, 900);
    return () => {
      live = false;
      window.clearTimeout(handle);
    };
  }, [base]);
  const knobs = useMemo(() => (found && found.base === base ? found.knobs : []), [found, base]);
  const notes = useMemo(() => (step && knobs.length ? measure(step) : { count: null, unit: 'iterations' as const }), [step, knobs.length]);

  const changed = Object.keys(values).length > 0 || usedN;
  const current = useMemo(() => (base && Object.keys(values).length ? apply(base, values, knobs) : base), [base, values, knobs]);
  const now = useMemo(() => (changed && current ? measure(current) : notes), [changed, current, notes]);

  const describe = (vals: KnobValues) => knobs.filter((k) => k.kind === 'limit' || k.used || usedN)
    .map((k) => `${labelOf(k)}${k.kind === 'input' ? ' = ' : ''}${vals[k.id] ?? k.value}`).join(', ');

  function set(k: Knob, value: number) {
    if (!Number.isInteger(value) || value < k.min) return;
    const next = { ...values, [k.id]: value };
    if (value === k.value) delete next[k.id];
    if (!base) return;
    const m = measure(apply(base, next, knobs));
    if (m.count === null || m.count > MAX_COUNT) {
      patch({ error: m.count === null && m.message && !/too/.test(m.message) ? `${labelOf(k)} = ${value}: ${m.message}` : `${labelOf(k)} = ${value} is too big to animate (try up to ${k.max}).` });
      return;
    }
    patch({ error: '', values: next, log: [{ label: describe(next), m }, ...log.filter((r) => r.label !== describe(next))].slice(0, 6) });
  }

  function reset() {
    patch({ values: {}, usedN: false, error: '' });
  }

  const inputs = knobs.filter((k): k is Extract<Knob, { kind: 'input' }> => k.kind === 'input');
  const limits = knobs.filter((k) => k.kind === 'limit');
  const canUseN = !usedN && step?.diagram.type === 'loop-run' && inputs.some((k) => k.id === 'N' && !k.used) && limits.length > 0;
  const key = changed ? `try:${usedN ? 'N' : ''}:${JSON.stringify(values)}` : 'notes';

  if (!step || !knobs.length) return NONE;

  const panel = (
    <section className="try" aria-label="Change the numbers">
      <p className="try__title">CHANGE THE NUMBERS <span>· the animation re-runs with them</span></p>
      <div className="try__knobs">
        {inputs.map((k) => (k.used || usedN
          ? <Stepper key={k.id} k={k} value={values[k.id] ?? k.value} onSet={(v) => set(k, v)} />
          : (
            <p key={k.id} className="try__unused">
              <code>{k.name}</code> doesn&apos;t change the work here: every {k.name} gives <b>{say(notes)}</b>.
              {canUseN && k.id === 'N' && (
                <button type="button" className="try__link" onClick={() => patch({ values: {}, log: [], usedN: true, error: '' })}>What if it used N?</button>
              )}
            </p>
          )))}
        {limits.map((k) => <Stepper key={k.id} k={k} value={values[k.id] ?? k.value} onSet={(v) => set(k, v)} />)}
      </div>
      <div className="try__result" aria-live="polite">
        <span>→ <b>{say(now)}</b></span>
        {changed && <span className="try__was">notes: {say(notes)}</span>}
        {changed && <button type="button" className="try__link" onClick={reset}>Back to the notes</button>}
      </div>
      {usedN && swapped && <p className="try__note">The first fixed limit now says <code>N</code> (a copy of the code; the notes are unchanged).</p>}
      {error && <p className="try__error" role="alert">{error}</p>}
      {log.length > 1 && (
        <ol className="try__log" aria-label="Your last runs">
          {log.map((r, i) => <li key={r.label} className={i === 0 ? 'is-latest' : undefined}><span>{r.label}</span><b>{say(r.m)}</b></li>)}
        </ol>
      )}
    </section>
  );
  return { step: changed ? current ?? null : null, key, panel };
}

function Stepper({ k, value, onSet }: { k: Knob; value: number; onSet: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const typed = k.kind === 'input' && k.typed;
  const name = k.kind === 'input' ? k.name : `${k.before.trim()} … ${k.after.trim()}`.trim();
  const commit = () => {
    if (draft === null) return;
    const v = Number(draft);
    setDraft(null);
    if (draft.trim() !== '' && Number.isInteger(v)) onSet(v);
  };
  return (
    <div className={`try-step${value !== k.value ? ' is-changed' : ''}`} role="group" aria-label={k.kind === 'input' ? `Input ${k.name}` : `Loop limit ${name}`}>
      <code className="try-step__name">{k.kind === 'input' ? `${k.name} =` : k.before}</code>
      {!typed && <button type="button" aria-label={`Decrease ${name}`} disabled={value <= k.min} onClick={() => onSet(value - 1)}>−</button>}
      <input
        inputMode="numeric"
        aria-label={name}
        value={draft ?? String(value)}
        size={Math.max(2, String(draft ?? value).length)}
        onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, ''))}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
      />
      {!typed && <button type="button" aria-label={`Increase ${name}`} disabled={value >= k.max} onClick={() => onSet(value + 1)}>+</button>}
      {k.kind === 'limit' && k.after && <code className="try-step__name">{k.after}</code>}
    </div>
  );
}
