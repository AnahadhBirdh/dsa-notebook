// The 1-second tray (docs/UI_V2_4_ALL.md section 2, the `machine` / `tray` look): 100 places, one
// paper cube per 10⁶ iterations; past 10⁸ the tray overflows (red layers on top); a stopwatch
// shows the time. The numbers come from the tray's own state machine helpers.
import { useId } from 'react';
import { box, diagonalOrder, iso, slab } from '../../scenes/iso/iso';
import { formatIterations, formatTwoDigits, PER_CUBE, PER_TRAY, PLACES } from '../../scenes/tray/machine';
import { Cube, IsoDefs, Slab } from './iso/IsoKit';

const G = iso(230, 60, 16 / 18);
const SLAB = slab(G, 0, 0, 10, 10, 18);
const ORDER = diagonalOrder(10, 10);

export function IsoTray({ iterations, label, className = '' }: { iterations: number; label: string; className?: string }) {
  const id = useId().replace(/:/g, '');
  const trays = iterations / PER_TRAY;
  const over = trays > 1;
  const layers = over ? 4 : 1;
  const count = Math.max(1, Math.min(PLACES, Math.round(iterations / PER_CUBE)));
  const cubes: { key: string; geo: ReturnType<typeof box>; layer: number; k: number }[] = [];
  for (let layer = 0; layer < layers; layer++)
    for (let k = 0; k < count; k++) {
      const [i, j] = ORDER[k] as [number, number];
      cubes.push({ key: `${layer}-${k}`, geo: box(G, i, j, { z0: layer * G.ch, layer }), layer, k: cubes.length });
    }
  cubes.sort((a, b) => a.geo.order - b.geo.order);
  const seconds = trays;
  const circ = 2 * Math.PI * 34;
  return (
    <svg className={`iso-svg iso-tray ${className}`} viewBox="0 0 520 300" role="img" aria-label={label}>
      <IsoDefs id={id} />
      <Slab geo={SLAB} id={id} bad={over} />
      <g key={`${iterations}`}>
        {cubes.map((q) => (
          <Cube key={q.key} geo={q.geo} id={id} tone={over && q.layer > 0 ? 'bad' : 'paper'} opacity={q.layer >= 2 ? (q.layer === 2 ? 0.75 : 0.45) : undefined} dropDelay={Math.min(q.k * 6, 900)} />
        ))}
      </g>
      <g className={`iso-watch${over ? ' is-over' : ''}`}>
        <circle className="iso-watch__track" cx={452} cy={70} r={34} strokeWidth={7} />
        <circle className="iso-watch__ring" cx={452} cy={70} r={34} strokeWidth={7} strokeDasharray={`${(Math.max(0.03, Math.min(1, seconds)) * circ).toFixed(1)} ${circ.toFixed(1)}`} transform="rotate(-90 452 70)" />
        <text className="iso-watch__value" x={452} y={75} textAnchor="middle" fontSize={15}>
          {seconds < 0.001 ? '< 0.001' : seconds >= 1000 ? formatIterations(seconds) : formatTwoDigits(seconds)} s
        </text>
        <text className="iso-watch__caption" x={452} y={122} textAnchor="middle">
          of the 1 s limit
        </text>
      </g>
      <text className="iso-label" x={20} y={284}>
        tray = 1 second = 10⁸ iterations · 1 cube = 10⁶
      </text>
    </svg>
  );
}
