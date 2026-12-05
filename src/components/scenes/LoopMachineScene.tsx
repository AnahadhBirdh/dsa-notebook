// `loop-machine` in the 3D kit (docs/UI_V2.md section 6, laid out in zones per UI_V2_1.md section 3):
//   labels       top band: the gate's check chip · bottom band: the update chip, the N line
//   main         the track (a row of paper tiles on a slab), the gate (an arch over the tile being
//                checked, drawn after the track and before the token), the purple token cube, and
//                the body block that stamps down when the body runs
//   instruments  the iteration counter: a tower of small cubes (at most 10, then "+n"), the number
//                under it; at least 24 px clear of the track
// Every value drawn comes from the scene's state.
import { useId, useMemo } from 'react';
import { formatSceneNumber } from '../../lib/formatSceneNumber';
import { box, iso, pt, pts, slab, stack } from '../../scenes/iso/iso';
import { Cube, IsoDefs, LeaderChip, Slab } from './iso/IsoKit';
import type { SceneDrawProps } from './SceneView';

const W = 520;
const H = 360;
const TOWER = 10;
const TOWER_AT = { x: 458, y: 226 };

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
  const at = value === null ? -1 : cells.indexOf(value);
  const gateAt = Math.max(0, at);

  // geometry: the track fitted into x 150 … 410 of the main zone; precomputed per track length
  const geo = useMemo(() => {
    const n = cells.length;
    const scale = Math.min(1.4, 260 / ((n + 1) * 18));
    const hw = 18 * scale;
    const g = iso(150 + hw, 178 - ((n + 1) * 9 * scale) / 2, scale);
    const tileTop = (k: number) => pt(g, k + 0.5, 0.5);
    const tile = (k: number) => pts([pt(g, k + 0.08, 0.08), pt(g, k + 0.92, 0.08), pt(g, k + 0.92, 0.92), pt(g, k + 0.08, 0.92)]);
    const gate = (k: number) => [
      box(g, k + 0.4, -0.3, { di: 0.2, dj: 0.2, inset: 1, h: g.ch * 3 }),
      box(g, k + 0.4, 1.1, { di: 0.2, dj: 0.2, inset: 1, h: g.ch * 3 }),
      box(g, k + 0.4, -0.3, { di: 0.2, dj: 1.6, inset: 1, z0: g.ch * 3, h: g.ch * 0.5 }),
    ];
    return { g, base: slab(g, 0, 0, n, 1, 14), tileTop, tile, gate, token0: box(g, 0, 0, { inset: 0.6, h: g.ch * 1.2 }) };
  }, [cells.length]);
  const towerG = useMemo(() => iso(TOWER_AT.x, TOWER_AT.y, 1), []);
  const tower = useMemo(() => stack(towerG, 0, 0, TOWER), [towerG]);
  const body = useMemo(() => box(iso(70, 232, 1.1), 0, 0, { di: 1.6, dj: 1.6, inset: 1, h: 16 }), []);

  const shift = (k: number) => {
    const [x0, y0] = pt(geo.g, 0, 0);
    const [x1, y1] = pt(geo.g, k, 0);
    return [x1 - x0, y1 - y0] as const;
  };
  const [dx, dy] = shift(Math.max(0, at));
  const gate = geo.gate(gateAt);
  const checking = phase === 'check' || phase === 'done';
  const bodyOn = phase === 'body' || (phase === 'update' && rounds > 0);
  const inTower = Math.min(rounds, TOWER);
  const towerTop = (tower[Math.max(0, inTower - 1)] ?? tower[0])?.topCenter ?? [TOWER_AT.x, TOWER_AT.y];

  return (
    <svg className="iso-svg lm3" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Loop machine: ${v} = ${value ?? 'not set yet'}, ${rounds} iterations, N = ${formatSceneNumber(state.n as number)}`}>
      <IsoDefs id={id} />
      <g data-zone="main">
        {/* the track */}
        <g data-anchor="track">
          <Slab geo={geo.base} id={id} />
          {cells.map((c, k) => {
            const [x, y] = geo.tileTop(k);
            return (
              <g key={c}>
                <polygon className={`lm3__tile${c === bound ? ' is-bound' : ''}${seen.includes(String(c)) ? ' is-seen' : ''}`} points={geo.tile(k)} />
                <text className="lm3__num" x={x} y={y + 4} textAnchor="middle">
                  {c}
                </text>
              </g>
            );
          })}
        </g>
        {/* the gate: an arch over the tile being checked */}
        <g className={`lm3__gate${checking ? ' is-on' : ''}${result === null ? '' : result ? ' is-yes' : ' is-no'}`} data-anchor="gate">
          {gate.map((b, k) => (
            <g key={k}>
              <polygon className="lm3__gate-side" points={b.left} />
              <polygon className="lm3__gate-side is-r" points={b.right} />
              <polygon className="lm3__gate-top" points={b.top} />
            </g>
          ))}
        </g>
        {/* the token */}
        {at >= 0 && (
          <g className="lm3__token" style={{ transform: `translate(${dx}px, ${dy}px)` }} data-anchor="token">
            <Cube geo={geo.token0} id={id} tone="ink" />
          </g>
        )}
        {/* the body block, stamping down each time the body runs */}
        <g className={`lm3__body${bodyOn ? ' is-on' : ''}`} data-anchor="body">
          <g key={`stamp-${rounds}-${bodyOn ? 1 : 0}`} className={bodyOn ? 'iso-stamp' : ''}>
            <Cube geo={body} id={id} />
          </g>
        </g>
      </g>
      {/* labels: the body's code above its block, the gate chip on top, the update chip and N below */}
      <g data-zone="labels">
        <text className="iso-label" x={70} y={184} textAnchor="middle">
          BODY
        </text>
        <text className="iso-text is-mono" x={70} y={210} textAnchor="middle">
          {String(params.body)}
        </text>
        <LeaderChip x={12} y={8} maxWidth={300} tone={result === false ? 'bad' : result ? 'good' : 'ink'} text={state.check ? `${String(state.check)} → ${result ? 'yes' : 'no'}` : `${v} ${String(params.cond)} ${formatSceneNumber(bound)}`} />
        <g data-anchor="update" className={`lm3__update${phase === 'update' ? ' is-on' : ''}`}>
          <LeaderChip x={12} y={308} maxWidth={200} tone="ink" text={`update ${v}${String(params.update)}`} />
        </g>
        <text className="iso-text is-dim" x={W - 12} y={H - 12} textAnchor="end">
          N = {formatSceneNumber(state.n as number)} · token = {v}
        </text>
      </g>
      {/* instruments: the iteration counter tower */}
      <g data-zone="instruments" data-anchor="counter">
        {tower.slice(0, inTower).map((c, k) => (
          <Cube key={k} geo={c} id={id} />
        ))}
        {inTower === 0 && <polygon className="lm3__empty" points={box(towerG, 0, 0, { h: 0.1 }).top} />}
        {rounds > TOWER && (
          <text className="iso-value" x={towerTop[0]} y={towerTop[1] - 12} textAnchor="middle">
            +{formatSceneNumber(rounds - TOWER)}
          </text>
        )}
        <text className="iso-label" x={TOWER_AT.x} y={TOWER_AT.y + 36} textAnchor="middle">
          ITERATIONS
        </text>
        <text className="iso-big" x={TOWER_AT.x} y={TOWER_AT.y + 70} fontSize={22} textAnchor="middle">
          {formatSceneNumber(rounds)}
        </text>
      </g>
    </svg>
  );
}
