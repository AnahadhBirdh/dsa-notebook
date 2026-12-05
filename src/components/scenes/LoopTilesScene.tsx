// `loop-machine` drawn as isometric tiles (docs/HOME_V2_3.md scene 2): one tile per value of the
// track, the loop variable as a cube that steps one tile per iteration and off the end when the
// check fails. Visited tiles are soft ink; the counter shows iterations and the check.
import type { SceneState } from '../../scenes/types';
import { CounterCard } from './CounterCard';

const LX = 50;
const LY = 82;
const W = 44;
const H = 22;
const P = (x: number, y: number) => `${x},${y}`;

export function LoopTilesScene({ state, params }: { state: SceneState; params: Record<string, unknown> }) {
  const [from, to] = (params.track as [number, number] | undefined) ?? [1, 8];
  const values = Array.from({ length: to - from + 1 }, (_, k) => from + k);
  const v = (state.value as number | null) ?? from;
  const pos = (k: number) => ({ x: LX + k * W * 0.9, y: LY + k * H * 0.9 });
  const tok = pos(v - from);
  const failed = state.checkResult === false;
  return (
    <svg className="scene-svg" viewBox="0 0 520 300" role="img" aria-label={`The loop variable ${String(state.var ?? 'i')} is ${v}; ${String(state.rounds)} iterations so far`}>
      <ellipse cx={200} cy={200} rx={200} ry={40} className="scene-shadow" />
      {values.map((n, k) => {
        const { x, y } = pos(k);
        const tone = n < v ? 'is-done' : n === v ? 'is-on' : '';
        return (
          <g key={n} className={`loop-tile ${tone}`}>
            <polygon className="loop-tile__side" points={[P(x - W / 2, y), P(x, y + H / 2), P(x + W / 2, y), P(x + W / 2, y + 10), P(x, y + H / 2 + 10), P(x - W / 2, y + 10)].join(' ')} />
            <polygon className="loop-tile__top" points={[P(x, y - H / 2), P(x + W / 2, y), P(x, y + H / 2), P(x - W / 2, y)].join(' ')} />
            <text className="loop-tile__n" x={x} y={y + 4} textAnchor="middle">
              {n}
            </text>
          </g>
        );
      })}
      <g className="loop-token" style={{ transform: `translate(${tok.x}px, ${tok.y}px)` }}>
        <polygon className="loop-token__top" points="-15,-22 0,-30 15,-22 0,-14" />
        <polygon className="loop-token__left" points="-15,-22 0,-14 0,4 -15,-4" />
        <polygon className="loop-token__right" points="0,-14 15,-22 15,-4 0,4" />
        <text className="loop-token__label" x={0} y={-36} textAnchor="middle">
          {String(state.var ?? 'i')}
        </text>
      </g>
      <CounterCard label="ITERATIONS" value={String(state.rounds)} small={state.check ? `${String(state.check)} ${failed ? '✗' : '✓'}` : undefined} bad={failed} />
    </svg>
  );
}
