// An array parameter's input box in the playground (docs/PLAYGROUND.md, v2-arrays "Inputs"):
// values separated by commas, buttons that fill it with N values, and a warning when there are fewer
// values than N (the code would read past the end). Part 30: one line (⤢ opens a bigger box), so
// the editor keeps most of the column.

import { useId, useState } from 'react';
import { DEFAULT_ARRAY } from '../../playground/interpreter';

interface Props {
  name: string;
  /** 1 or 2 dimensions. */
  dims: number;
  value: string;
  onChange: (value: string) => void;
  /** The value of a parameter named N (else 10): how many values the buttons make. */
  n: number;
  nName: string | null;
}

const MAX_FILL = 1000;

function fill(kind: 'random' | 'sorted' | 'reverse', n: number): string {
  const count = Math.max(0, Math.min(n, MAX_FILL));
  const values = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * 99));
  if (kind === 'sorted') values.sort((a, b) => a - b);
  if (kind === 'reverse') values.sort((a, b) => b - a);
  return values.join(', ');
}

/** How many values the text holds ("7, 3, 9" → 3; "" → 0). */
function countValues(text: string): number {
  const t = text.trim().replace(/^\[|\]$/g, '').trim();
  return t === '' ? 0 : t.split(',').length;
}

export function ArrayParamField({ name, dims, value, onChange, n, nName }: Props) {
  const id = useId();
  const count = dims === 1 ? countValues(value) : null;
  const short = count !== null && nName !== null && count < n;
  const [big, setBig] = useState(false);
  return (
    <div className={`pg-field pg-field--array${big ? ' is-big' : ''}`}>
      <label htmlFor={id}>
        <code>{name}</code> =
      </label>
      {big ? (
        <textarea
          id={id}
          className="pg-array-big"
          value={value}
          rows={4}
          onChange={(e) => onChange(e.target.value)}
          placeholder={dims === 1 ? DEFAULT_ARRAY : '[[1, 2], [3, 4]]'}
          aria-describedby={short ? `${id}-warn` : undefined}
          spellCheck={false}
        />
      ) : (
        <input
          id={id}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={dims === 1 ? DEFAULT_ARRAY : '[[1, 2], [3, 4]]'}
          aria-describedby={short ? `${id}-warn` : undefined}
          spellCheck={false}
        />
      )}
      <button type="button" className="pg-array-expand" aria-expanded={big} aria-label={big ? `Make the ${name} box one line again` : `Open a bigger box for ${name}`} title={big ? 'One line' : 'Bigger box'} onClick={() => setBig((b) => !b)}>
        {big ? '⤡' : '⤢'}
      </button>
      {dims === 1 && (
        <span className="pg-array-fill" role="group" aria-label={`Fill ${name} with ${Math.min(n, MAX_FILL)} values`}>
          <button type="button" className="pg-btn pg-btn--quiet pg-btn--small" onClick={() => onChange(fill('random', n))}>
            Random
          </button>
          <button type="button" className="pg-btn pg-btn--quiet pg-btn--small" onClick={() => onChange(fill('sorted', n))}>
            Sorted
          </button>
          <button type="button" className="pg-btn pg-btn--quiet pg-btn--small" onClick={() => onChange(fill('reverse', n))}>
            Reverse
          </button>
        </span>
      )}
      {short && (
        <p id={`${id}-warn`} className="pg-array-warn" role="status">
          {name} has {count} value{count === 1 ? '' : 's'} but {nName} = {n}: reading {name}[{count}] will stop with an out-of-range error.
        </p>
      )}
    </div>
  );
}
