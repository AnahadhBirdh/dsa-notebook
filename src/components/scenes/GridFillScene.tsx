// `grid-fill` (docs/LEARN_MODE.md): a nested loop as a grid of `i,j` cells; each inner iteration
// fills the next cell, row by row. The current cell is ink with white text, earlier ones soft ink.
import type { SceneState } from '../../scenes/types';
import { CounterCard } from './CounterCard';

const CELL = 52;
const STEP_X = 62;
const STEP_Y = 58;

export function GridFillScene({ state }: { state: SceneState; params?: Record<string, unknown> }) {
  const rows = state.rows as number;
  const cols = state.cols as number;
  const filled = state.filled as number;
  const x0 = 100;
  const y0 = 48;
  const curI = state.i as number | null;
  return (
    <svg className="scene-svg" viewBox="0 0 520 300" role="img" aria-label={`Grid ${rows} by ${cols}: ${filled} of ${rows * cols} cells filled`}>
      <text className="grid-fill__head" x={x0 + (cols * STEP_X - 10) / 2} y={36} textAnchor="middle">
        j = 1 … {cols} →
      </text>
      {Array.from({ length: rows }, (_, i) => (
        <text key={i} className={`grid-fill__row${curI === i + 1 ? ' is-on' : ''}`} x={x0 - 10} y={y0 + i * STEP_Y + 30} textAnchor="end" data-anchor={`row:${i}`}>
          i = {i + 1}
        </text>
      ))}
      {Array.from({ length: rows * cols }, (_, k) => {
        const i = Math.floor(k / cols);
        const j = k % cols;
        const x = x0 + j * STEP_X;
        const y = y0 + i * STEP_Y;
        const tone = k === filled - 1 ? 'is-on' : k < filled - 1 ? 'is-done' : '';
        return (
          <g key={k} className={`grid-cell ${tone}`}>
            <rect x={x} y={y} width={CELL} height={CELL} rx={9} className="grid-cell__box" />
            <text x={x + CELL / 2} y={y + CELL / 2 + 4} textAnchor="middle" className="grid-cell__t">
              {i + 1},{j + 1}
            </text>
          </g>
        );
      })}
      <CounterCard label="INNER LOOP" value={String(filled)} small={state.done ? '= N²' : curI ? `i=${curI} j=${String(state.j)}` : undefined} />
    </svg>
  );
}
