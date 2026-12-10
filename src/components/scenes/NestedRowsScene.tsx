// `nested-rows` (docs/UI_V2_4.md section 3): an isometric floor; one row per value of the outer
// variable (an `i=…` tile at its start: current ink, done soft ink, not yet faint), one cube per
// round of the inner loop with the inner value on its top (the current cube is purple). The floor
// is a grid: one cell per inner slot, columns = the longest row (Part 28). Up to 24 columns the cubes
// sit flat (smaller when there are many); above 24 every row stacks in towers of 5 (each cube's
// number on its front face). Every label is drawn in a top layer, so a cube never hides one. More
// than 10 rows: the first 8, a "⋮" row, the last. viewBox 900 × 430.
import { useId, useMemo } from 'react';
import { box, iso, pt } from '../../scenes/iso/iso';
import { roundsOf, shownRows, type NestedRowsRow } from '../../scenes/nested-rows/machine';
import type { SceneState } from '../../scenes/types';
import { Cube, IsoDefs } from './iso/IsoKit';

const W = 900;
const H = 430;
const TOWER = 5;
/** Up to this many columns every cube sits flat (the cubes shrink to fit); more: towers of 5. */
const MAX_COLS = 24;
const CUBE_INSET = 0.78;

export function NestedRowsScene({ state, params, keyLines, inlineKey = true }: { state: SceneState; params: Record<string, unknown>; keyLines?: string[]; inlineKey?: boolean }) {
  const id = useId().replace(/:/g, '');
  const rows = (params.rows as NestedRowsRow[]) ?? [];
  const outerVar = String(params.outerVar ?? 'i');
  const innerVar = String(params.innerVar ?? 'j');
  const { rows: shown, gapAfter } = shownRows(rows.length);
  // a slot per drawn row, plus one for the "⋮" row
  const slots: ({ kind: 'row'; k: number } | { kind: 'gap' })[] = [];
  shown.forEach((k, idx) => {
    slots.push({ kind: 'row', k });
    if (idx === gapAfter) slots.push({ kind: 'gap' });
  });
  // PROMPTS-PART28.md items 3, 9: columns = the largest inner count of any row (one floor cell per
  // inner slot); above 24, every row stacks in towers of 5, the same way
  const maxCount = Math.max(1, ...shown.map((k) => roundsOf(rows[k] as NestedRowsRow)));
  const towers = maxCount > MAX_COLS;
  const cols = towers ? Math.ceil(maxCount / TOWER) : maxCount;
  const ni = cols + 1.4;
  const nj = slots.length;
  const lift = towers ? TOWER : 1;
  const scale = Math.min(2.4, 820 / ((ni + nj) * 18), 360 / ((ni + nj) * 9 + lift * 14 + 10));
  const g = useMemo(() => {
    const probe = iso(0, 0, scale);
    const left = pt(probe, 0, nj)[0];
    const right = pt(probe, ni, 0)[0];
    const top = pt(probe, 0, 0)[1] - lift * probe.ch;
    const bottom = pt(probe, ni, nj)[1];
    return iso(W / 2 - (left + right) / 2, (H - (bottom - top)) / 2 - top, scale);
  }, [scale, ni, nj, lift]);
  // label size follows the cube size
  const fontSize = Math.max(7, Math.min(15, g.hw * 0.62));

  const curRow = state.row as number;
  const phase = String(state.phase);
  const rowState = (k: number): 'done' | 'current' | 'later' => {
    if (phase === 'done') return 'done';
    if (k === curRow) return 'current';
    if (k < curRow || (phase === 'gap' && k < rows.length - 1)) return 'done';
    return 'later';
  };

  type Item = { key: string; order: number; node: React.ReactNode };
  const items: Item[] = [];
  /** labels go in their own layer, drawn after every cube, so no cube can cover one (item 7) */
  const labels: React.ReactNode[] = [];
  slots.forEach((slot, j) => {
    if (slot.kind === 'gap') {
      // on the i=… column, sized like the labels, so it never sits on the next row's first cube
      const [x, y] = pt(g, 0.45, j + 0.45);
      labels.push(
        <text key="gap" className="nr-gap" x={x} y={y + fontSize * 0.35} textAnchor="middle" style={{ fontSize: Math.round(fontSize * 1.35) }}>
          ⋮
        </text>,
      );
      return;
    }
    const r = rows[slot.k] as NestedRowsRow;
    const st = rowState(slot.k);
    const n = st === 'done' ? roundsOf(r) : st === 'current' ? (state.cube as number) : 0;
    // the floor: one cell per inner slot
    for (let c = 0; c < cols; c++) {
      const cell = box(g, 1.4 + c, j, { h: 0, inset: 0.92 });
      items.push({ key: `floor-${j}-${c}`, order: -100000 + j * 100 + c, node: <polygon key={`floor-${j}-${c}`} className="nr-floor" points={cell.top} /> });
    }
    // the i=… tile
    const tile = box(g, 0, j, { di: 1.3, h: g.ch * 0.35, inset: 0.9 });
    items.push({
      key: `tile-${j}`,
      order: j * 1000 + 1,
      node: (
        <g key={`tile-${j}`} className={`nr-tile is-${st}`} data-anchor={`row:${j}`}>
          <polygon className="nr-tile__side" points={tile.left} />
          <polygon className="nr-tile__side is-r" points={tile.right} />
          <polygon className="nr-tile__top" points={tile.top} />
        </g>
      ),
    });
    const rowLabel = (
      <text key={`tl-${j}`} className={`nr-tile__t is-${st}`} x={tile.topCenter[0]} y={tile.topCenter[1] + 4} textAnchor="middle">
        {outerVar}={r.outer}
      </text>
    );
    if (towers) items.push({ key: `tl-${j}`, order: j * 1000 + 998, node: rowLabel });
    else labels.push(rowLabel);
    for (let c = 0; c < n; c++) {
      const col = towers ? Math.floor(c / TOWER) : c;
      const layer = towers ? c % TOWER : 0;
      const geo = box(g, 1.4 + col, j, { z0: layer * g.ch, layer });
      const isCur = st === 'current' && c === n - 1 && phase === 'cube';
      items.push({
        key: `c-${slot.k}-${c}`,
        order: j * 1000 + 2 + col * 10 + layer,
        node: (
          <g key={`c-${slot.k}-${c}`} className="nr-cube">
            <Cube geo={geo} id={id} tone={isCur ? 'ink' : 'paper'} dropDelay={st === 'current' && c === n - 1 ? 0 : undefined} />
          </g>
        ),
      });
      const label = r.inner[c];
      if (label === undefined) continue;

      // flat: on the top face; in a tower: on the front face (each cube keeps its own number)
      const pad = (1 - CUBE_INSET) / 2;
      const [x, y] = towers ? pt(g, 1.4 + col + 0.5, j + 1 - pad, layer * g.ch + g.ch / 2) : geo.topCenter;
      const text = (
        <text key={`cl-${slot.k}-${c}`} className={`nr-cube__t${isCur ? ' is-cur' : ''}`} x={x} y={y + fontSize * 0.33} textAnchor="middle" style={{ fontSize }}>
          {label}
        </text>
      );
      // flat rows: every label on top of all cubes. Towers: a row's numbers go with that row (after
      // its own cubes), so a tower in front hides the numbers behind it, as it hides those cubes.
      if (towers) items.push({ key: `cl-${slot.k}-${c}`, order: j * 1000 + 999, node: text });
      else labels.push(text);
    }
  });
  items.sort((a, b) => a.order - b.order);

  const key = keyLines ?? [`one row = one value of ${outerVar}`, 'one cube = one round of the inner loop', `the number on a cube = ${innerVar} before it changes`];
  return (
    <svg className="nr-svg" data-towers={towers || undefined} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Rows of cubes: ${String(state.outer)} rows so far, ${String(state.inner)} cubes`}>
      <IsoDefs id={id} />
      {inlineKey && <g className="nr-key" data-zone="labels">
        <text className="nr-key__title" x={22} y={30}>
          HOW TO READ IT
        </text>
        {key.map((l, k) => (
          <text key={k} className="nr-key__line" x={22} y={50 + k * 19}>
            {l}
          </text>
        ))}
      </g>}
      {items.map((it) => it.node)}
      <g className="nr-labels">{labels}</g>
    </svg>
  );
}
