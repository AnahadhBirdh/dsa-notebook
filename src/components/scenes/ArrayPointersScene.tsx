// array-pointers (PROMPTS-PART30.md, Phase 116): one array or vector as a row of paper tiles
// (values on top, indexes under), or as bars of those heights; the int variables used as its
// indexes as labelled pointers above their cells (first --ink, then green, then orange); the cell
// being read outlined blue, a written cell green; when two pointers walk toward each other the
// cells between them shaded (still to check) and the ones already done faded. Values are exactly
// the trace's (lib/variables.ts rows). Guide content: the student's own code, never the notes.
import { motion, type Transition } from 'motion/react';
import { useId, useState } from 'react';
import type { TraceArray } from '../../playground/interpreter';
import { sceneCells, stillToCheck, type POINTER_TONES } from '../../lib/arrayScene';

type Tone = (typeof POINTER_TONES)[number];

interface Props {
  name: string;
  array: TraceArray;
  /** Each pointer's colour (stable over the run). */
  tones: Map<string, Tone>;
  /** The two pointers that walk toward each other (the shaded range), if any. */
  pair: [string, string] | null;
  initialView: 'cells' | 'bars';
  transition: Transition;
}

const W = 900;

export function ArrayPointersScene({ name, array, tones, pair, initialView, transition }: Props) {
  const [view, setView] = useState(initialView);
  const id = useId().replace(/:/g, '');
  const slots = sceneCells(array);
  const n = slots.length;
  const range = stillToCheck(array, pair);
  const gap = n > 24 ? 4 : 8;
  const cw = Math.min(72, (W - 40 - gap * (n - 1)) / Math.max(1, n));
  const x0 = (W - (cw * n + gap * (n - 1))) / 2;
  const xOf = (slot: number) => x0 + slot * (cw + gap);
  const slotOf = (index: number) => slots.findIndex((s) => s.kind === 'cell' && s.index === index);
  const fs = Math.round(Math.max(13, Math.min(26, cw * 0.42)));
  const depth = Math.max(4, Math.min(9, cw * 0.14)); // the tile's thickness (3D paper)
  const ptrH = Math.max(18, fs + 6); // one pointer label's row
  // the values' size: the longest one fits its tile (monospace, about 0.62 em per character)
  const longest = Math.max(1, ...slots.map((x) => (x.kind === 'cell' ? x.value.length : 1)));
  const vfs = Math.max(8, Math.min(fs, Math.floor((cw - 6) / (0.62 * longest))));

  const numbers = slots.map((s) => (s.kind === 'cell' ? Number(s.value) : NaN));
  const finite = numbers.filter((v) => Number.isFinite(v));
  const max = Math.max(1, ...finite.map((v) => Math.abs(v)));
  const bars = view === 'bars' && finite.length > 0;

  // vertical layout: pointers on top, then the tiles (or the bars), then the indexes
  const ptrRows = Math.max(1, ...slots.map((s) => (s.kind === 'cell' ? array.pointers.filter((p) => p.index === s.index).length : 0)));
  const ptrTop = 14;
  const top = ptrTop + ptrRows * ptrH + fs + 20;
  const barMax = 240;
  const cellH = Math.max(40, Math.min(62, cw * 0.9));
  const base = bars ? top + barMax : top + cellH; // the bottom of the tiles / bars
  const H = base + depth + 34;

  const is = (list: [number, number][], index: number) => list.some(([, c]) => c === index);
  const label = `${name}: ${slots
    .map((s) => (s.kind === 'cell' ? `[${s.index}] = ${s.value}` : '…'))
    .join(', ')}${array.pointers.length ? `; ${array.pointers.map((p) => `${p.name} at ${p.index}`).join(', ')}` : ''}${range ? `; still to check: ${range[0]} to ${range[1]}` : ''}`;

  return (
    <div className="aps">
      <div className="aps-head">
        <code className="aps-name">
          {name} <span className="aps-size">({array.dims[0] ?? 0} elements)</span>
        </code>
        <div className="aps-switch" role="radiogroup" aria-label="Draw the array as">
          {(['cells', 'bars'] as const).map((v) => (
            <button key={v} type="button" role="radio" aria-checked={view === v} className={`aps-switch__btn${view === v ? ' is-on' : ''}`} onClick={() => setView(v)}>
              {v === 'cells' ? 'Cells' : 'Bars'}
            </button>
          ))}
        </div>
      </div>
      <svg className="aps-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        <defs>
          <filter id={`${id}-sh`} x="-20%" y="-20%" width="140%" height="160%">
            <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="var(--svg-shadow)" floodOpacity="var(--shadow-opacity)" />
          </filter>
        </defs>
        {/* still to check: a band behind the cells from the left pointer to the right one */}
        {range && slotOf(range[0]) >= 0 && slotOf(range[1]) >= 0 && (
          <motion.rect
            data-from={range[0]}
            data-to={range[1]}
            className="aps-range"
            initial={false}
            animate={{ x: xOf(slotOf(range[0])) - gap / 2 - 2, width: xOf(slotOf(range[1])) - xOf(slotOf(range[0])) + cw + gap + 4 }}
            transition={transition}
            y={top - 10}
            height={base - top + depth + 32}
            rx={12}
          />
        )}
        {slots.map((s, k) => {
          const x = xOf(k);
          if (s.kind === 'gap')
            return (
              <text key={`gap-${k}`} className="aps-gap" x={x + cw / 2} y={base - 8} textAnchor="middle" fontSize={fs}>
                …
              </text>
            );
          const write = is(array.write, s.index);
          const read = !write && is(array.read, s.index);
          const done = range !== null && (s.index < range[0] || s.index > range[1]);
          const v = numbers[k] ?? NaN;
          const h = bars ? Math.max(6, (Math.abs(Number.isFinite(v) ? v : 0) / max) * barMax) : cellH;
          const y = base - h;
          const tone = write ? ' is-write' : read ? ' is-read' : '';
          return (
            <g key={`c-${s.index}`} className={`aps-cell${tone}${done ? ' is-done' : ''}${s.value === '—' ? ' is-unset' : ''}`} data-index={s.index} data-value={s.value} {...(write || read ? { 'data-bubble-anchor': '' } : {})}>
              {/* 3D paper: the thickness (bottom and right faces), then the face */}
              <polygon className="aps-cell__side" points={`${x},${base} ${x + cw},${base} ${x + cw + depth * 0.6},${base + depth} ${x + depth * 0.6},${base + depth}`} />
              <polygon className="aps-cell__side is-right" points={`${x + cw},${y} ${x + cw + depth * 0.6},${y + depth} ${x + cw + depth * 0.6},${base + depth} ${x + cw},${base}`} />
              <motion.rect className="aps-cell__face" x={x} width={cw} rx={Math.min(8, cw / 5)} initial={false} animate={{ y, height: h }} transition={transition} filter={`url(#${id}-sh)`} />
              <text className="aps-cell__value" x={x + cw / 2} y={bars ? y - 8 : y + h / 2 + vfs * 0.36} textAnchor="middle" fontSize={vfs}>
                {s.value}
              </text>
              <text className="aps-cell__index" x={x + cw / 2} y={base + depth + 20} textAnchor="middle" fontSize={Math.max(11, fs - 5)}>
                {s.index}
              </text>
            </g>
          );
        })}
        {/* the pointers: a label and an arrow above the cell they point at (stacked when two share one) */}
        {array.pointers.map((p) => {
          const slot = slotOf(p.index);
          if (slot < 0) return null;
          const stack = array.pointers.filter((q) => q.index === p.index);
          const row = stack.findIndex((q) => q.name === p.name);
          const v = numbers[slot] ?? NaN;
          // the arrow stops above the bar's value (Bars) or the tile (Cells)
          const tipY = bars ? base - Math.max(6, (Math.abs(Number.isFinite(v) ? v : 0) / max) * barMax) - fs - 12 : top - 4;
          // two pointers on one cell: their names stack upward from the arrow
          const labelY = tipY - 16 - (stack.length - 1 - row) * ptrH;
          return (
            <motion.g key={`p-${p.name}`} className={`aps-ptr is-${tones.get(p.name) ?? 'ink'}`} data-pointer={p.name} data-index={p.index} initial={false} animate={{ x: xOf(slot) + cw / 2 }} transition={transition}>
              <text className="aps-ptr__name" x={0} y={labelY} textAnchor="middle" fontSize={Math.max(14, fs)}>
                {p.name}
              </text>
              <line className="aps-ptr__line" x1={0} x2={0} y1={labelY + 4} y2={tipY} />
              <path className="aps-ptr__tip" d={`M -5 ${tipY - 7} L 0 ${tipY} L 5 ${tipY - 7} Z`} />
            </motion.g>
          );
        })}
      </svg>
    </div>
  );
}
