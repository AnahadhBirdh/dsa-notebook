// `nested-rows` (docs/UI_V2_4.md section 3): an isometric floor; one row per value of the outer
// variable (an `i=…` tile at its start: current ink, done soft ink, not yet faint), one cube per
// round of the inner loop with the inner value on its top (the current cube is purple). More than
// 12 cubes in a row stack in towers of 5; more than 10 rows: the first 8, a "⋮" row, the last.
// Cubes drop in (the shared iso-drop, no motion with reduced motion). viewBox 900 × 430.
import { useId, useMemo } from 'react';
import { box, iso, pt } from '../../scenes/iso/iso';
import { MAX_FLAT_CUBES, roundsOf, shownRows, type NestedRowsRow } from '../../scenes/nested-rows/machine';
import type { SceneState } from '../../scenes/types';
import { Cube, IsoDefs } from './iso/IsoKit';

const W = 900;
const H = 430;
const TOWER = 5;

/** Floor columns a row needs (towers of 5 past 12 cubes). */
const colsOf = (n: number) => (n > MAX_FLAT_CUBES ? Math.ceil(n / TOWER) : n);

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
  const maxCols = Math.max(1, ...shown.map((k) => colsOf(roundsOf(rows[k] as NestedRowsRow))));
  const towers = shown.some((k) => roundsOf(rows[k] as NestedRowsRow) > MAX_FLAT_CUBES);
  // fit the floor (tile column + cube columns) × slots into the card
  const ni = maxCols + 1.4;
  const nj = slots.length;
  const lift = towers ? TOWER : 1;
  const scale = Math.min(2.4, 820 / ((ni + nj) * 18), 360 / ((ni + nj) * 9 + lift * 14 + 10));
  const g = useMemo(() => {
    const probe = iso(0, 0, scale);
    const left = pt(probe, 0, nj)[0];
    const right = pt(probe, ni, 0)[0];
    const top = pt(probe, 0, 0)[1] - lift * probe.ch;
    const bottom = pt(probe, ni, nj)[1];
    return iso(W / 2 + 60 - (left + right) / 2, (H - (bottom - top)) / 2 - top + 18, scale);
  }, [scale, ni, nj, lift]);

  const curRow = state.row as number;
  const curCube = state.cube as number;
  const phase = String(state.phase);
  const rowState = (k: number): 'done' | 'current' | 'later' => {
    if (phase === 'done') return 'done';
    if (k === curRow) return 'current';
    if (k < curRow || (phase === 'gap' && k < rows.length - 1)) return 'done';
    return 'later';
  };

  type Item = { key: string; order: number; node: React.ReactNode };
  const items: Item[] = [];
  slots.forEach((slot, j) => {
    if (slot.kind === 'gap') {
      const [x, y] = pt(g, 0.7, j + 0.5);
      items.push({
        key: 'gap',
        order: j * 100,
        node: (
          <text key="gap" className="nr-gap" x={x} y={y + 4} textAnchor="middle">
            ⋮
          </text>
        ),
      });
      return;
    }
    const r = rows[slot.k] as NestedRowsRow;
    const st = rowState(slot.k);
    const n = st === 'done' ? roundsOf(r) : st === 'current' ? curCube : 0;
    // the floor of the row
    const floor = box(g, 0, j, { di: ni, dj: 1, h: 0, inset: 0.96 });
    items.push({ key: `floor-${j}`, order: -1000 + j, node: <polygon key={`floor-${j}`} className="nr-floor" points={floor.top} /> });
    // the i=… tile
    const tile = box(g, 0, j, { di: 1.3, h: g.ch * 0.35, inset: 0.9 });
    items.push({
      key: `tile-${j}`,
      order: j * 100 + 1,
      node: (
        <g key={`tile-${j}`} className={`nr-tile is-${st}`} data-anchor={`row:${j}`}>
          <polygon className="nr-tile__side" points={tile.left} />
          <polygon className="nr-tile__side is-r" points={tile.right} />
          <polygon className="nr-tile__top" points={tile.top} />
          <text className="nr-tile__t" x={tile.topCenter[0]} y={tile.topCenter[1] + 4} textAnchor="middle">
            {outerVar}={r.outer}
          </text>
        </g>
      ),
    });
    for (let c = 0; c < n; c++) {
      const col = roundsOf(r) > MAX_FLAT_CUBES ? Math.floor(c / TOWER) : c;
      const layer = roundsOf(r) > MAX_FLAT_CUBES ? c % TOWER : 0;
      const geo = box(g, 1.4 + col, j, { z0: layer * g.ch, layer });
      const isCur = st === 'current' && c === n - 1 && phase === 'cube';
      const label = r.inner[c];
      items.push({
        key: `c-${slot.k}-${c}`,
        order: j * 100 + 2 + col * 10 + layer,
        node: (
          <g key={`c-${slot.k}-${c}`}>
            <Cube geo={geo} id={id} tone={isCur ? 'ink' : 'paper'} dropDelay={st === 'current' && c === n - 1 ? 0 : undefined} />
            {label !== undefined && (layer === TOWER - 1 || c === n - 1 || roundsOf(r) <= MAX_FLAT_CUBES) && (
              <text className={`nr-cube__t${isCur ? ' is-cur' : ''}`} x={geo.topCenter[0]} y={geo.topCenter[1] + 4} textAnchor="middle">
                {label}
              </text>
            )}
          </g>
        ),
      });
    }
  });
  items.sort((a, b) => a.order - b.order);

  const key = keyLines ?? [`one row = one value of ${outerVar}`, 'one cube = one round of the inner loop', `the number on a cube = ${innerVar} before it changes`];
  return (
    <svg className="nr-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Rows of cubes: ${String(state.outer)} rows so far, ${String(state.inner)} cubes`}>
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
    </svg>
  );
}
