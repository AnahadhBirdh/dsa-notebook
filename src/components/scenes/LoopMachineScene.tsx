// `loop-machine` in the 3D kit (docs/UI_V2.md section 6): the track is a row of paper tiles on a slab,
// the loop variable is a purple token cube that hops tile to tile, the gate is an arch over the
// track that flashes green (yes) or red (no), the body is a paper block that stamps down, and the
// counter is a stack of small cubes. Every value drawn comes from the scene's state.
import { useId, useMemo } from 'react';
import { formatSceneNumber } from '../../lib/formatSceneNumber';
import { box, iso, pt, pts, slab, stack } from '../../scenes/iso/iso';
import { Cube, IsoDefs, LeaderChip, Slab } from './iso/IsoKit';
import type { SceneDrawProps } from './SceneView';

const W = 520;
const H = 360;
const MAX_STACK = 12;

export function LoopMachineScene({ state, params }: SceneDrawProps) {
  const id = useId().replace(/:/g, '');
  const track = params.track as [number, number];
  const value = state.value as number | null;
  const bound = state.bound as number;
  const from = Math.min(track[0], value ?? track[0]);
  const to = Math.max(track[1], bound + 1, value ?? track[1]);
  const cells = Array.from({ length: to - from + 1 }, (_, k) => from + k);
  const phase = state.phase as string;
  const result = state.checkResult as boolean | null;
  const rounds = state.rounds as number;
  const seen = (state.history as string[] | undefined) ?? [];
  const v = String(params.var);

  // geometry: the track along i, scaled to fit; precomputed once per track length
  const geo = useMemo(() => {
    const n = cells.length;
    const scale = Math.min(1.7, 300 / (n * 18));
    const g = iso(190, 150 - n * 9 * scale * 0.5, scale);
    const base = slab(g, 0, 0, n, 1, 14);
    const tileTop = (k: number) => pt(g, k + 0.5, 0.5);
    const tokenAt0 = box(g, 0, 0, { inset: 0.6, h: g.ch * 1.2 });
    const gateI = bound - from + 1;
    const pillarA = box(g, gateI - 0.1, -0.45, { di: 0.2, dj: 0.2, inset: 1, h: g.ch * 3 });
    const pillarB = box(g, gateI - 0.1, 1.25, { di: 0.2, dj: 0.2, inset: 1, h: g.ch * 3 });
    const beam = box(g, gateI - 0.1, -0.45, { di: 0.2, dj: 1.9, inset: 1, z0: g.ch * 3, h: g.ch * 0.5 });
    const counter = stack(iso(462, 240, 1), 0, 0, MAX_STACK);
    const body = box(iso(440, 84, 1.3), 0, 0, { di: 1.6, dj: 1.6, inset: 1, h: 18 });
    return { g, n, base, tileTop, tokenAt0, gateI, pillarA, pillarB, beam, counter, body };
  }, [cells.length, bound, from]);

  const at = value === null ? -1 : cells.indexOf(value);
  const step = (k: number) => {
    const [x0, y0] = pt(geo.g, 0, 0);
    const [x1, y1] = pt(geo.g, k, 0);
    return `translate(${x1 - x0}px, ${y1 - y0}px)`;
  };
  const gateTone = result === null ? '' : result ? ' is-yes' : ' is-no';
  const checking = phase === 'check' || phase === 'done';
  const bodyOn = phase === 'body' || (phase === 'update' && rounds > 0);
  const [bx, by] = geo.beam.topCenter;
  const [tx, ty] = at >= 0 ? (() => {
    const [cx, cy] = geo.tokenAt0.topCenter;
    const [x0, y0] = pt(geo.g, 0, 0);
    const [x1, y1] = pt(geo.g, at, 0);
    return [cx + x1 - x0, cy + y1 - y0];
  })() : [0, 0];
  const counterShown = Math.min(rounds, MAX_STACK);

  return (
    <svg className="iso-svg lm3" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Loop machine: ${v} = ${value ?? 'not set yet'}, ${rounds} iterations, N = ${formatSceneNumber(state.n as number)}`}>
      <IsoDefs id={id} />
      {/* the track */}
      <g data-anchor="track">
        <Slab geo={geo.base} id={id} />
        {cells.map((c, k) => {
          const g = geo.g;
          const tile = pts([pt(g, k + 0.08, 0.08), pt(g, k + 0.92, 0.08), pt(g, k + 0.92, 0.92), pt(g, k + 0.08, 0.92)]);
          const [x, y] = geo.tileTop(k);
          return (
            <g key={c}>
              <polygon className={`lm3__tile${c === bound ? ' is-bound' : ''}${seen.includes(String(c)) ? ' is-seen' : ''}`} points={tile} />
              <text className="lm3__num" x={x} y={y + 4} textAnchor="middle">
                {c}
              </text>
            </g>
          );
        })}
      </g>
      {/* the gate: an arch over the track after the bound */}
      <g className={`lm3__gate${checking ? ' is-on' : ''}${gateTone}`} data-anchor="gate">
        {[geo.pillarA, geo.pillarB, geo.beam].map((b, k) => (
          <g key={k}>
            <polygon className="lm3__gate-side" points={b.left} />
            <polygon className="lm3__gate-side is-r" points={b.right} />
            <polygon className="lm3__gate-top" points={b.top} />
          </g>
        ))}
      </g>
      {/* the token */}
      {at >= 0 && (
        <g className="lm3__token" style={{ transform: step(at) }} data-anchor="token">
          <Cube geo={geo.tokenAt0} id={id} tone="ink" />
          <text className="lm3__token-name" x={geo.tokenAt0.topCenter[0]} y={geo.tokenAt0.topCenter[1] - 10} textAnchor="middle">
            {v}
          </text>
        </g>
      )}
      {/* the body block, stamping down each time the body runs */}
      <g className={`lm3__body${bodyOn ? ' is-on' : ''}`} data-anchor="body">
        <g key={`stamp-${rounds}-${bodyOn ? 1 : 0}`} className={bodyOn ? 'iso-stamp' : ''}>
          <Cube geo={geo.body} id={id} />
        </g>
        <text className="iso-label" x={geo.body.topCenter[0]} y={geo.body.topCenter[1] - 40} textAnchor="middle">
          BODY
        </text>
        <text className="iso-text is-mono" x={geo.body.topCenter[0]} y={geo.body.topCenter[1] - 24} textAnchor="middle">
          {String(params.body)}
        </text>
      </g>
      {/* the counter: a stack of small cubes, one per iteration (at most 12 drawn) */}
      <g data-anchor="counter">
        {geo.counter.slice(0, counterShown).map((c, k) => (
          <Cube key={k} geo={c} id={id} />
        ))}
        {counterShown === 0 && <polygon className="lm3__empty" points={box(iso(462, 240, 1), 0, 0, { h: 0.1 }).top} />}
        <text className="iso-label" x={470} y={290} textAnchor="middle">
          ITERATIONS
        </text>
        <text className="iso-big" x={470} y={316} fontSize={22} textAnchor="middle">
          {formatSceneNumber(rounds)}
        </text>
      </g>
      {/* chips: the gate's check and the update */}
      <LeaderChip x={8} y={8} width={236} anchor={undefined} tone={result === false ? 'bad' : result ? 'good' : 'ink'} text={state.check ? `${String(state.check)} → ${result ? 'yes' : 'no'}` : `${v} ${String(params.cond)} ${formatSceneNumber(bound)}`} to={[bx, by - 4]} />
      <g data-anchor="update" className={`lm3__update${phase === 'update' ? ' is-on' : ''}`}>
        <LeaderChip x={8} y={312} width={170} tone="ink" text={`update ${v}${String(params.update)}`} to={at >= 0 ? [tx, ty] : undefined} />
      </g>
      <text className="iso-text is-dim" x={W - 8} y={H - 6} textAnchor="end">
        N = {formatSceneNumber(state.n as number)} · the token is {v}
      </text>
    </svg>
  );
}
