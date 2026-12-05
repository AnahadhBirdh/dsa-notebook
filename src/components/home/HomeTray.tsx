// The home page's live tray demo (docs/HOME_V2_2.md section 2): the `tray` scene, small. Pick an
// algorithm (O(N) … O(N²)) and N (10³ / 10⁵ / 10⁶); the cubes drop in, the stopwatch fills, and the
// verdict pill and one sentence update. The numbers come from the lesson tray's own state machine
// (scenes/tray/machine.ts: trayCase), so they always match the lesson; the four algorithms are the
// ones of Class 6 step tle-try's scene.
import { useId, useState } from 'react';
import { learnStep } from '../../lib/learn';
import { box, diagonalOrder, iso, slab } from '../../scenes/iso/iso';
import { trayCase, type TrayCase } from '../../scenes/tray/machine';
import { traySentence } from '../../scenes/tray/sentence';
import { Cube, IsoDefs, Slab } from '../scenes/iso/IsoKit';

const NS: { n: number; label: string }[] = [
  { n: 1000, label: '10³' },
  { n: 100000, label: '10⁵' },
  { n: 1000000, label: '10⁶' },
];
const G = iso(230, 60, 16 / 18);
const SLAB = slab(G, 0, 0, 10, 10, 18);
const ORDER = diagonalOrder(10, 10);

/** The tle-try scene's cases (the same four algorithms as the lesson). */
function cases(): TrayCase[] {
  const params = learnStep('class-06', 'tle-try')?.scene?.params as { cases?: TrayCase[] } | undefined;
  return params?.cases ?? [];
}

export function HomeTray({ algo, n, onPick, compact = false }: { algo: number; n: number; onPick?: (algo: number, n: number) => void; compact?: boolean }) {
  const id = useId().replace(/:/g, '');
  const all = cases();
  const c = all[algo] ?? all[0];
  const N = NS[n] ?? NS[1];
  const r = c && N ? trayCase(c, N.n) : null;
  const seconds = r?.secondsValue ?? 0;
  const over = (r?.layers ?? 1) > 1;
  const cubes = (() => {
    if (!r) return [];
    const out: { key: string; geo: ReturnType<typeof box>; layer: number; k: number }[] = [];
    for (let layer = 0; layer < r.layers; layer++)
      for (let k = 0; k < r.cubes; k++) {
        const [i, j] = ORDER[k] as [number, number];
        out.push({ key: `${layer}-${k}`, geo: box(G, i, j, { z0: layer * G.ch, layer }), layer, k: out.length });
      }
    return out.sort((a, b) => a.geo.order - b.geo.order);
  })();
  const circ = 2 * Math.PI * 34;
  if (!r || !c || !N) return null;
  const tone = r.verdict === 'works' ? 'good' : r.verdict === 'TLE' ? 'bad' : 'warn';
  const verdict = r.verdict === 'works' ? 'Works' : r.verdict === 'TLE' ? 'TLE' : 'Might fail or pass';
  return (
    <div className="home-tray">
      {!compact && (
        <div className="home-tray__head">
          <span className="home-tray__eyebrow">TRY IT · WILL IT FIT IN ONE SECOND?</span>
          <span className={`home-tray__verdict is-${tone}`}>{verdict}</span>
        </div>
      )}
      <svg className="home-tray__svg" viewBox="0 0 520 300" role="img" aria-label={`${c.label} with N = ${N.label}: ${verdict}`}>
        <IsoDefs id={id} />
        <Slab geo={SLAB} id={id} bad={over} />
        <g key={`${algo}-${n}`}>
          {cubes.map((q) => (
            <Cube key={q.key} geo={q.geo} id={id} tone={over && q.layer > 0 ? 'bad' : 'paper'} opacity={q.layer >= 2 ? (q.layer === 2 ? 0.75 : 0.45) : undefined} dropDelay={Math.min(q.k * 6, 900)} />
          ))}
        </g>
        <g className={`iso-watch${over ? ' is-over' : ''}`}>
          <circle className="iso-watch__track" cx={452} cy={70} r={34} strokeWidth={7} />
          <circle className="iso-watch__ring" cx={452} cy={70} r={34} strokeWidth={7} strokeDasharray={`${(Math.max(0.03, Math.min(1, seconds)) * circ).toFixed(1)} ${circ.toFixed(1)}`} transform="rotate(-90 452 70)" />
          <text className="iso-watch__value" x={452} y={75} textAnchor="middle" fontSize={15}>
            {r.seconds} s
          </text>
          <text className="iso-watch__caption" x={452} y={122} textAnchor="middle">
            of the 1 s limit
          </text>
        </g>
        <text className="iso-label" x={20} y={284}>
          tray = 1 second = 10⁸ iterations · 1 cube = 10⁶
        </text>
      </svg>
      {onPick && (
        <div className="home-tray__controls">
          <div className="home-seg" role="group" aria-label="Algorithm">
            {all.map((a, k) => (
              <button key={a.label} type="button" aria-pressed={k === algo} onClick={() => onPick(k, n)}>
                {a.label}
              </button>
            ))}
          </div>
          <div className="home-seg" role="group" aria-label="N">
            {NS.map((x, k) => (
              <button key={x.label} type="button" aria-pressed={k === n} onClick={() => onPick(algo, k)}>
                N = {x.label}
              </button>
            ))}
          </div>
        </div>
      )}
      {!compact && <p className="home-tray__say">{traySentence(c.label, N.label, r)}</p>}
    </div>
  );
}

/** The demo with its own picks (the hero before Part 24's showcase). */
export function HomeTrayDemo() {
  const [pick, setPick] = useState({ algo: 3, n: 1 });
  return <HomeTray algo={pick.algo} n={pick.n} onPick={(algo, n) => setPick({ algo, n })} />;
}
