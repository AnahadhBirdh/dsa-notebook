// `race` in the 3D kit (docs/UI_V2.md section 6): one slab lane per loop; each iteration drops a
// paper cube into its lane (up to 40 cubes drawn; past that the lane is full and a chip says how
// many more); the N dial is a leader chip. Counts come from the scene's state.
import { useId, useMemo } from 'react';
import { formatSceneNumber } from '../../lib/formatSceneNumber';
import { box, dropDelay, iso, pt, slab } from '../../scenes/iso/iso';
import { Cube, IsoDefs, LeaderChip, Slab } from './iso/IsoKit';
import type { SceneDrawProps } from './SceneView';

const LEN = 10;
const ROWS = 4;
const LANE_H = 128;
const MAX = LEN * ROWS;

export function RaceScene({ state, params }: SceneDrawProps) {
  const id = useId().replace(/:/g, '');
  const lanes = params.lanes as { label: string; expr: string }[];
  const counts = lanes.map((_, k) => state[`count:${k}`] as number);
  const H = 96 + lanes.length * LANE_H;
  // one lane per loop, each with its own origin, stacked down the picture
  const geo = useMemo(
    () =>
      lanes.map((_, k) => {
        const g = iso(300, 66 + k * LANE_H, 0.8);
        const cubes = Array.from({ length: MAX }, (_, c) => box(g, c % LEN, Math.floor(c / LEN)));
        return { slab: slab(g, 0, 0, LEN, ROWS, 10), cubes, label: pt(g, 0, ROWS), end: pt(g, LEN, ROWS / 2) };
      }),
    [lanes],
  );

  return (
    <svg data-zone="main" className="iso-svg race3" viewBox={`0 0 520 ${H}`} role="img" aria-label={`Race, N = ${formatSceneNumber(state.n as number)}: ${lanes.map((l, k) => `${l.label} ${formatSceneNumber(counts[k] ?? 0)} iterations`).join(', ')}`}>
      <IsoDefs id={id} />
      <g data-anchor="dial">
        <LeaderChip x={12} y={8} maxWidth={220} tone="ink" text={`N = ${formatSceneNumber(state.n as number)}`} />
      </g>
      {lanes.map((l, k) => {
        const c = counts[k] ?? 0;
        const shown = Math.min(c, MAX);
        const lane = geo[k];
        if (!lane) return null;
        return (
          <g key={k} data-anchor={`lane:${k}`}>
            <Slab geo={lane.slab} id={id} />
            {/* key per count: a new count drops its cubes in again */}
            <g key={`${k}-${c}`}>
              {lane.cubes.slice(0, shown).map((q, d) => (
                <Cube key={d} geo={q} id={id} dropDelay={dropDelay(d)} />
              ))}
            </g>
            <text data-zone="labels" className="iso-text" x={lane.label[0] - 10} y={lane.label[1] - 6} textAnchor="end">
              {l.label}
            </text>
            <text data-zone="labels" className="iso-value" x={lane.label[0] - 10} y={lane.label[1] + 12} textAnchor="end">
              {formatSceneNumber(c)} iterations
            </text>
            {c > MAX && (
              <text data-zone="labels" className="iso-text is-dim" x={508} y={lane.end[1] + 44} textAnchor="end">
                + {formatSceneNumber(c - MAX)} more
              </text>
            )}
          </g>
        );
      })}
      <text data-zone="labels" className="iso-text is-dim" x={508} y={30} textAnchor="end">
        1 cube = 1 iteration · a lane holds {MAX}
      </text>
    </svg>
  );
}
