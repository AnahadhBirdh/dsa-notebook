// One number of "Change the numbers" for steps without code: − / + or type a value (Enter or leaving
// the field applies it). Same look as the code steps' controls (.try-step in lesson-v25.css).
import { useState } from 'react';
import type { OwnInput } from '../../lib/ownNumbers';

export function OwnStepper({ input, value, onSet }: { input: OwnInput; value: number; onSet: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const v = Number(draft);
    setDraft(null);
    if (draft.trim() !== '' && Number.isInteger(v)) onSet(v);
  };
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
