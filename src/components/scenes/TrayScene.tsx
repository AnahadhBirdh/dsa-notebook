// `tray` (docs/UI_V2.md section 7, the approved design's scene): a 1-second tray of 10 × 10 places
// (= 10⁸ iterations); each paper cube is 10⁶ iterations and drops in. Past one tray (TLE) the rim
// turns red, red cubes stack up (two solid layers, two fading), three dashed ghost trays rise and a
// tag says "× {trays} trays"; the stopwatch goes red. All values come from the scene's state.
import { useId, useMemo } from 'react';
import { box, diagonalOrder, dropDelay, iso, lifted, pt, slab } from '../../scenes/iso/iso';
import { Cube, IsoDefs, IsoKey, LeaderChip, Slab, Stopwatch } from './iso/IsoKit';
import type { SceneDrawProps } from './SceneView';

const N = 10;
const G = iso(250, 150, 1);
const SLAB = slab(G, 0, 0, N, N, 22);
const ORDER = diagonalOrder(N, N);

export function TrayScene({ state }: SceneDrawProps) {
  const id = useId().replace(/:/g, '');
  const cubes = (state.cubes as number) || 0;
  const layers = (state.layers as number) || 1;
  const over = layers > 1;
  const seconds = Number(String(state.seconds ?? '0').replace(/,/g, ''));
  const loaded = state.label !== null;

  // the cubes of this case, back to front (diagonal, then layer); precomputed per case
  const drawn = useMemo(() => {
    const out: { key: string; geo: ReturnType<typeof box>; layer: number; k: number }[] = [];
    for (let layer = 0; layer < layers; layer++)
      for (let k = 0; k < cubes; k++) {
        const [i, j] = ORDER[k] as [number, number];
        out.push({ key: `${layer}-${k}`, geo: box(G, i, j, { z0: layer * G.ch, layer }), layer, k: out.length });
      }
    return out.sort((a, b) => a.geo.order - b.geo.order);
  }, [cubes, layers]);

  const last = ORDER[Math.max(0, cubes - 1)] as [number, number];
  const newest = over ? pt(G, 0, 0, 4 * G.ch) : pt(G, last[0] + 0.5, last[1] + 0.5, G.ch);
  const { back, left, front } = SLAB.corners;

  return (
    <svg className="iso-svg tray3" viewBox="0 0 620 440" role="img" aria-label={loaded ? `A one-second tray holding ${String(state.iterations)} iterations for ${String(state.label)}: ${String(state.fill)}, ${String(state.seconds)} s, ${String(state.verdict)}` : 'An empty one-second tray'}>
      <IsoDefs id={id} />
      <g data-zone="main">
      <g data-anchor="tray">
        <Slab geo={SLAB} id={id} bad={over} />
        <text className="iso-label tray3__edge" x={left[0] + 14} y={left[1] + 20} transform={`rotate(26.6 ${left[0] + 14} ${left[1] + 20})`}>
          1 SECOND TRAY · HOLDS 10⁸
        </text>
        {loaded && (
          <text className={`iso-value${over ? ' is-bad' : ''}`} x={front[0] + 44} y={front[1] + 4} transform={`rotate(-26.6 ${front[0] + 44} ${front[1] + 4})`}>
            {String(state.fill)}
          </text>
        )}
      </g>
      {/* a new case drops its cubes in again */}
      <g key={`case-${String(state.case)}`}>
        {drawn.map((c) => (
          <Cube key={c.key} geo={c.geo} id={id} tone={over && c.layer > 0 ? 'bad' : 'paper'} opacity={c.layer >= 2 ? (c.layer === 2 ? 0.75 : 0.45) : undefined} dropDelay={dropDelay(c.k)} />
        ))}
      </g>
      <circle className="tray3__newest" cx={newest[0]} cy={newest[1]} r={3} data-anchor="newest" />
      {over &&
        [1, 2, 3].map((k) => (
          <polygon key={k} className="iso-ghost iso-rise" style={{ animationDelay: `${900 + k * 180}ms` }} opacity={1 - k * 0.25} points={lifted(SLAB, (4 + k * 1.2) * G.ch)} />
        ))}
      </g>
      <g data-zone="labels">
      {over && (
        <g data-anchor="overflow">
          <rect className="iso-tag__box" x={318} y={20} width={170} height={52} rx={12} />
          <text className="iso-tag__big" x={403} y={42} textAnchor="middle">
            × {String(state.trays)} trays
          </text>
          <text className="iso-tag__small" x={403} y={60} textAnchor="middle">
            only 1 tray = 1 second allowed
          </text>
          <path className="iso-tag__line" d={`M318 46 C 290 46, 280 70, ${back[0] + 12} ${back[1] - 4 * G.ch - 8}`} />
        </g>
      )}
      {loaded && <LeaderChip x={12} y={12} maxWidth={220} tone={over ? 'bad' : 'good'} text={`${String(state.iterations)} iterations`} to={newest} />}
      </g>
      <g data-zone="instruments">
      <Stopwatch cx={548} cy={352} fraction={seconds} over={seconds > 1} value={loaded ? `${String(state.seconds)} s` : '0 s'} caption="judge stopwatch" anchor="stopwatch" />
      </g>
      <g data-zone="key">
        <IsoKey x={40} y={404} id={id} text="1 cube = 10⁶ iterations · 100 cubes fill the tray" anchor="key" />
      </g>
    </svg>
  );
}
