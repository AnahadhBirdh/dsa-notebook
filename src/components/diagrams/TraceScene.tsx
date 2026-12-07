// The scene of a code-run trace on the v2.5 pages (PROMPTS-PART30.md, Phase 116): a scene is never
// empty.
//   1D arrays and vectors  → array-pointers (cells or bars, the index pointers, the range still to
//                            check), with the other variables as small boxes under it
//   2D arrays              → the trace board's grid
//   only plain variables   → one paper tile per variable (value on top, name under)
//   nothing in scope yet   → one tile saying so
import type { Transition } from 'motion/react';
import type { VariableRow } from '../../lib/variables';
import { ArrayPointersScene } from '../scenes/ArrayPointersScene';
import { IsoStrip } from '../scenes/IsoStrip';
import { TraceBoard } from './TraceBoard';
import type { POINTER_TONES } from '../../lib/arrayScene';

export interface ArrayRunInfo {
  pair: [string, string] | null;
  tones: Map<string, (typeof POINTER_TONES)[number]>;
  view: 'cells' | 'bars';
}

interface Props {
  rows: VariableRow[];
  /** Per 1D array: its pointers' colours, the converging pair, Cells or Bars (from the whole run). */
  arrays: Map<string, ArrayRunInfo>;
  transition: Transition;
}

/** At most this many arrays are drawn big (the rest are in the Variables card). */
const MAX_ARRAYS = 2;

export function TraceScene({ rows, arrays, transition }: Props) {
  const flat = rows.filter((r) => r.array && r.array.dims.length === 1).slice(0, MAX_ARRAYS);
  const grids = rows.filter((r) => r.array && r.array.dims.length !== 1);
  const scalars = rows.filter((r) => !r.array && !r.tested);
  if (flat.length > 0)
    return (
      <div className="trace-scene">
        {flat.map((r) => {
          const info = arrays.get(r.name);
          return r.array ? <ArrayPointersScene key={r.name} name={r.name} array={r.array} tones={info?.tones ?? new Map()} pair={info?.pair ?? null} initialView={info?.view ?? 'cells'} transition={transition} /> : null;
        })}
        {grids.length > 0 && <TraceBoard rows={grids} />}
        {scalars.length > 0 && (
          <ul className="trace-scene__vars" aria-label="Other variables">
            {scalars.map((r) => (
              <li key={r.name} className={`trace-scene__var${r.changed ? ' is-changed' : ''}`}>
                <code>{r.name}</code>
                <strong>{r.value ?? '—'}</strong>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  if (grids.length > 0) return <TraceBoard rows={[...grids, ...scalars]} />;
  const items = scalars.length
    ? scalars.map((r) => ({ top: r.value ?? '—', sub: r.name, tone: r.changed ? ('on' as const) : r.value === null ? ('later' as const) : ('done' as const) }))
    : [{ top: '—', sub: 'no variables yet', tone: 'later' as const }];
  return (
    <IsoStrip
      items={items}
      perRow={6}
      height={300}
      label={scalars.length ? `Variables: ${scalars.map((r) => `${r.name} = ${r.value ?? 'not set'}`).join(', ')}` : 'No variables yet'}
    />
  );
}
