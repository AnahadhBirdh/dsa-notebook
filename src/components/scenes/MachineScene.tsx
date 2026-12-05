// `machine` in the 3D kit (docs/UI_V2.md section 6): the CPU is a paper cube with a clock face; the
// instructions of one iteration are small cubes that light up as they assemble into one iteration
// block; the timer is the judge stopwatch (red past the limit); the verdict is a stamp. A `tryIt`
// beat adds N and complexity pickers with a Run button (computed like runCode: machineRun, verdictFor).
import { useId, useMemo, useState } from 'react';
import { formatSceneNumber } from '../../lib/formatSceneNumber';
import { pretty } from '../../lib/mathExpr';
import { machineRun, verdictFor } from '../../scenes/machine/machine';
import { box, iso, pt, slab } from '../../scenes/iso/iso';
import { Cube, IsoDefs, Slab, Stopwatch } from './iso/IsoKit';
import type { SceneDrawProps } from './SceneView';

export function MachineScene({ state, params, beat }: SceneDrawProps) {
  const id = useId().replace(/:/g, '');
  const hz = (params.hz as number | undefined) ?? 1e9;
  const limit = (params.limitSec as number | undefined) ?? 1;
  const chips = params.instructions as string[];
  const k = state.insPerIter as number;
  const lit = state.chipsLit as number;
  const [tried, setTried] = useState<{ label: string; n: number; iterations: number; seconds: number } | null>(null);
  const seconds = tried ? tried.seconds : (state.seconds as number);
  const verdict = tried ? verdictFor(tried.seconds, limit) : (state.verdict as string | null);
  const strip = Array.from({ length: Math.max(k, chips.length) }, (_, j) => chips[j % chips.length] ?? '·').slice(0, k);

  const geo = useMemo(() => {
    const cpu = box(iso(96, 104, 1), 0, 0, { di: 3, dj: 3, h: 46, inset: 1 });
    const g = iso(250, 112, 0.9);
    const base = slab(g, 0, 0, Math.max(k, 1), 1, 8);
    const cubes = Array.from({ length: k }, (_, j) => box(g, j, 0));
    return { cpu, base, cubes, slabBottom: Math.max(...[pt(g, k, 1)[1], pt(g, 0, 1)[1]]) + 8 };
  }, [k]);
  const [cx, cy] = geo.cpu.topCenter;
  // the instruction chips: rows of at most 5, under the iteration block
  const CHIP_W = 92;
  const chipTop = Math.max(250, geo.slabBottom + 16);
  const rows = Math.ceil(strip.length / 5);
  const H = chipTop + rows * 36 + 8;

  return (
    <div className="mach3">
      <svg className="iso-svg" viewBox={`0 0 520 ${H}`} role="img" aria-label={`CPU at ${formatSceneNumber(hz)} ticks per second; one iteration is ${k} instructions; ${formatSceneNumber(state.iters as number)} iterations, ${formatSceneNumber(seconds)} s${verdict ? `: ${verdict}` : ''}`}>
        <IsoDefs id={id} />
        {/* main: the CPU with its clock, and one iteration's k instruction cubes */}
        <g data-zone="main">
          <g data-anchor="cpu">
            <Cube geo={geo.cpu} id={id} />
            <ellipse className="mach3__clock" cx={cx} cy={cy} rx={30} ry={15} />
            <line className="mach3__hand" x1={cx} y1={cy} x2={cx + 20 * Math.cos(((state.ticks as number) % 12) * 0.5)} y2={cy - 10 * Math.sin(((state.ticks as number) % 12) * 0.5)} />
          </g>
          <g data-anchor="iteration">
            <Slab geo={geo.base} id={id} />
            {geo.cubes.map((q, j) => (
              <g key={j} className={j < lit ? 'mach3__ins is-lit' : 'mach3__ins'}>
                <Cube geo={q} id={id} dropDelay={j < lit ? j * 80 : undefined} />
              </g>
            ))}
          </g>
        </g>
        {/* labels: what the CPU and the clock say; the instruction chips in rows of 5 */}
        <g data-zone="labels">
          <text className="iso-label" x={12} y={22}>
            CPU · {params.code ? String(params.code).toUpperCase() : 'JUDGE SERVER'}
          </text>
          <text className="iso-text" x={12} y={42}>
            {formatSceneNumber(hz)} ticks / second
          </text>
          <g data-anchor="counter">
            <text className="iso-label" x={230} y={22}>
              CLOCK
            </text>
            <text className="iso-text is-mono" x={230} y={42}>
              {formatSceneNumber(state.ticks as number)} ticks · {formatSceneNumber(state.iters as number)} iter.
            </text>
          </g>
          <text className="iso-label" x={12} y={chipTop - 10}>
            ONE ITERATION = {k} INSTRUCTIONS
          </text>
          {strip.map((c, j) => {
            const x = 12 + (j % 5) * (CHIP_W + 6);
            const y = chipTop + Math.floor(j / 5) * 36;
            return (
              <g key={j} className={`mach3__chip${j < lit ? ' is-lit' : ''}`}>
                <rect x={x} y={y} width={CHIP_W} height={28} rx={14} />
                <text x={x + CHIP_W / 2} y={y + 19} textAnchor="middle">
                  {c}
                </text>
              </g>
            );
          })}
        </g>
        {/* instruments: the judge stopwatch */}
        <g data-zone="instruments">
          <Stopwatch cx={462} cy={112} fraction={seconds / limit} over={seconds > limit} value={`${formatSceneNumber(seconds)} s`} under={`of ${formatSceneNumber(limit)} s`} caption="judge stopwatch" anchor="timer" />
        </g>
      </svg>
      {beat.do === 'tryIt' && <TryIt args={beat.args ?? {}} insPerIter={k} hz={hz} onRun={setTried} result={tried ? `${tried.label}, N = ${formatSceneNumber(tried.n)}: ${formatSceneNumber(tried.iterations)} iterations, ${formatSceneNumber(tried.seconds)} s → ${verdictFor(tried.seconds, limit)}` : null} />}
    </div>
  );
}

function TryIt({ args, insPerIter, hz, onRun, result }: { args: Record<string, unknown>; insPerIter: number; hz: number; onRun: (r: { label: string; n: number; iterations: number; seconds: number }) => void; result: string | null }) {
  const ns = (args.ns as number[] | undefined) ?? [1000];
  const exprs = (args.exprs as { label: string; expr: string }[] | undefined) ?? [{ label: 'O(N)', expr: 'N' }];
  const [n, setN] = useState(ns[0] ?? 1000);
  const [e, setE] = useState(0);
  return (
    <div className="mach__controls extra-box" data-anchor="controls">
      <label>
        N ={' '}
        <select value={n} onChange={(x) => setN(Number(x.target.value))} aria-label="N">
          {ns.map((v) => (
            <option key={v} value={v}>
              {formatSceneNumber(v)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Complexity{' '}
        <select value={e} onChange={(x) => setE(Number(x.target.value))} aria-label="Complexity">
          {exprs.map((x, j) => (
            <option key={x.label} value={j}>
              {x.label} ({pretty(x.expr)})
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className="checkpoint__btn is-primary"
        onClick={() => {
          const x = exprs[e] ?? exprs[0];
          if (!x) return;
          const r = machineRun(x.expr, n, insPerIter, hz);
          onRun({ label: x.label, n, iterations: r.iterations, seconds: r.seconds });
        }}
      >
        ▶ Run
      </button>
      {result && (
        <p className="mach3__tried" aria-live="polite">
          {result}
        </p>
      )}
    </div>
  );
}
