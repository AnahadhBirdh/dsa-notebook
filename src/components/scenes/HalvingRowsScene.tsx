// `halving-rows` (docs/LEARN_MODE.md): one row of blocks per value of i (N, N/2, …, 1). Rows still
// to come wait faintly; the current row is ink, earlier rows soft ink. Counter: halvings so far.
import { halvingValues } from '../../scenes/halving-rows/machine';
import type { SceneState } from '../../scenes/types';
import { CounterCard } from './CounterCard';

export function HalvingRowsScene({ state }: { state: SceneState; params?: Record<string, unknown> }) {
  const n = state.n as number;
  const rows = halvingValues(n);
  const shown = state.shown as number;
  const name = String(state.var ?? 'i');
  const gap = Math.min(52, 260 / rows.length);
  const cellW = Math.min(18, 290 / n);
  return (
    <svg className="scene-svg" viewBox="0 0 520 300" role="img" aria-label={`${name} = ${String(state.value ?? n)} after ${String(state.halvings)} halvings`}>
      {rows.map((v, k) => {
        const y = 34 + k * gap;
        const tone = k === shown - 1 ? 'is-on' : k < shown ? 'is-done' : 'is-wait';
        return (
          <g key={k} className={`half-row ${tone}`} data-anchor={`row:${k}`}>
            <text className="half-row__label" x={14} y={y + 18}>
              {name} = {v}
            </text>
            {Array.from({ length: v }, (_, j) => (
              <rect key={j} className="half-row__cell" x={96 + j * cellW} y={y} width={cellW - 3} height={26} rx={5} />
            ))}
          </g>
        );
      })}
      <CounterCard label="HALVINGS" value={String(state.halvings)} small={state.done ? `${String(state.check)} ✗` : state.value !== null ? `${name} = ${String(state.value)}` : undefined} bad={state.done === true} />
    </svg>
  );
}
