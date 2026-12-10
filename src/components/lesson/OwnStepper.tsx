// The "Change the numbers" box for steps without code, and one number in it: − / + or type a value
// (Enter or leaving the field applies it), or a drop-down for a pick from a list. Same look as the
// code steps' box (.try / .try-step in lesson-v25.css).
import { useState, type ReactNode } from 'react';
import type { OwnInput, OwnValues } from '../../lib/ownNumbers';

export interface Run { label: string; result: string }

export function OwnStepper({ input, value, onSet }: { input: OwnInput; value: number; onSet: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const v = Number(draft);
    setDraft(null);
    if (draft.trim() !== '' && Number.isInteger(v)) onSet(v);
  };
  if (input.options) {
    return (
      <div className={`try-step${value !== input.value ? ' is-changed' : ''}`} role="group" aria-label={`Input ${input.name}`}>
        <code className="try-step__name">{input.name} =</code>
        <select className="try-step__pick" aria-label={input.name} value={value} onChange={(e) => onSet(Number(e.target.value))}>
          {input.options.map((o, k) => <option key={o} value={k}>{o}</option>)}
        </select>
      </div>
    );
  }
  return (
    <div className={`try-step${value !== input.value ? ' is-changed' : ''}`} role="group" aria-label={`Input ${input.name}`}>
      <code className="try-step__name">{input.name} =</code>
      <button type="button" aria-label={`Decrease ${input.name}`} disabled={value <= input.min} onClick={() => onSet(value - 1)}>−</button>
      <input
        inputMode="numeric"
        aria-label={input.name}
        value={draft ?? String(value)}
        size={Math.max(2, String(draft ?? value).length)}
        onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, ''))}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
      />
      <button type="button" aria-label={`Increase ${input.name}`} disabled={value >= input.max} onClick={() => onSet(value + 1)}>+</button>
    </div>
  );
}

export function NumbersBox({ inputs, values, title, result, notesResult, error, log, onSet, onReset }: {
  inputs: OwnInput[]; values: OwnValues; title: string; result: string | null; notesResult: string; error: string; log: Run[];
  onSet: (input: OwnInput, value: number) => void; onReset: () => void;
}): ReactNode {
  const changed = Object.keys(values).length > 0;
  return (
    <section className="try" aria-label="Change the numbers">
      <p className="try__title">CHANGE THE NUMBERS <span>· {title}</span></p>
      <div className="try__knobs">
        {inputs.map((input) => <OwnStepper key={input.id} input={input} value={values[input.id] ?? input.value} onSet={(v) => onSet(input, v)} />)}
      </div>
      <div className="try__result" aria-live="polite">
        <span>→ <b>{result ?? notesResult}</b></span>
        {result && <span className="try__was">notes: {notesResult}</span>}
        {changed && <button type="button" className="try__link" onClick={onReset}>Back to the notes</button>}
      </div>
      {error && <p className="try__error" role="alert">{error}</p>}
      {log.length > 1 && (
        <ol className="try__log" aria-label="Your last runs">
          {log.map((r, i) => <li key={r.label} className={i === 0 ? 'is-latest' : undefined}><span>{r.label}</span><b>{r.result}</b></li>)}
        </ol>
      )}
    </section>
  );
}

