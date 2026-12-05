// `machine` in the 3D kit (docs/UI_V2.md section 6): the CPU is a paper cube with a clock face; the
// instructions of one iteration are small cubes that light up as they assemble into one iteration
// block; the timer is the judge stopwatch (red past the limit); the verdict is a stamp. A `tryIt`
// beat adds N and complexity pickers with a Run button (computed like runCode: machineRun, verdictFor).
import { useId, useMemo, useState } from 'react';
import { formatSceneNumber } from '../../lib/formatSceneNumber';
import { pretty } from '../../lib/mathExpr';
import { machineRun, verdictFor } from '../../scenes/machine/machine';
import { box, iso, slab } from '../../scenes/iso/iso';
import { Cube, IsoDefs, Slab, Stopwatch } from './iso/IsoKit';
import type { SceneDrawProps } from './SceneView';

const VERDICT_TONE: Record<string, string> = { works: 'is-good', 'might fail or pass': 'is-warn', TLE: 'is-bad' };

export function MachineScene({ state, params, beat }: SceneDrawProps) {
  const id = useId().replace(/:/g, '');
  const hz = (params.hz as number | undefined) ?? 1e9;
  const limit = (params.limitSec as number | undefined) ?? 1;
  const chips = params.instructions as string[];
  const k = state.insPerIter as number;
  const lit = state.chipsLit as number;
  const [tried, setTried] = useState<{ label: string; n: number; iterations: number; seconds: number } | null>(null);
  const shown = tried ?? (state.iterations !== null ? { label: String(state.label), n: state.n as number, iterations: state.iterations as number, seconds: state.seconds as number } : null);
  const seconds = tried ? tried.seconds : (state.seconds as number);
  const verdict = tried ? verdictFor(tried.seconds, limit) : (state.verdict as string | null);
  const strip = Array.from({ length: Math.max(k, chips.length) }, (_, j) => chips[j % chips.length] ?? '·').slice(0, k);

  const geo = useMemo(() => {
    const cpuG = iso(120, 96, 1);
    const cpu = box(cpuG, 0, 0, { di: 3, dj: 3, h: 46, inset: 1 });
    const g = iso(200, 200, 0.9);
    const base = slab(g, 0, 0, Math.max(k, 1), 1, 8);
    const cubes = Array.from({ length: k }, (_, j) => box(g, j, 0));
    return { cpu, base, cubes };
  }, [k]);
  const [cx, cy] = geo.cpu.topCenter;

  return (
    <div className="mach3">
      <svg className="iso-svg" viewBox="0 0 520 380" role="img" aria-label={`CPU at ${formatSceneNumber(hz)} ticks per second; one iteration is ${k} instructions; ${formatSceneNumber(state.iters as number)} iterations, ${formatSceneNumber(seconds)} s${verdict ? `: ${verdict}` : ''}`}>
        <IsoDefs id={id} />
        {/* the CPU with its clock */}
        <g data-anchor="cpu">
          <Cube geo={geo.cpu} id={id} />
          <ellipse className="mach3__clock" cx={cx} cy={cy} rx={30} ry={15} />
          <line className="mach3__hand" x1={cx} y1={cy} x2={cx + 20 * Math.cos(((state.ticks as number) % 12) * 0.5)} y2={cy - 10 * Math.sin(((state.ticks as number) % 12) * 0.5)} />
          <text className="iso-label" x={cx} y={30} textAnchor="middle">
            CPU · {params.code ? String(params.code).toUpperCase() : 'JUDGE SERVER'}
          </text>
          <text className="iso-text" x={cx} y={48} textAnchor="middle">
            {formatSceneNumber(hz)} ticks / second
          </text>
        </g>
        {/* the clock counter */}
        <g data-anchor="counter">
          <text className="iso-label" x={250} y={30}>
            CLOCK
          </text>
          <text className="iso-text is-mono" x={250} y={50}>
            {formatSceneNumber(state.ticks as number)} ticks · {formatSceneNumber(state.iters as number)} iterations
          </text>
        </g>
        {/* one iteration: k instruction cubes */}
        <g data-anchor="iteration">
          <Slab geo={geo.base} id={id} />
          {geo.cubes.map((q, j) => (
            <g key={j} className={j < lit ? 'mach3__ins is-lit' : 'mach3__ins'}>
              <Cube geo={q} id={id} dropDelay={j < lit ? j * 80 : undefined} />
            </g>
          ))}
          <text className="iso-label" x={8} y={176}>
            ONE ITERATION = {k} INSTRUCTIONS
          </text>
          <text className="iso-text is-mono is-dim mach3__names" x={8} y={330}>
            {strip.map((c, j) => (
              <tspan key={j} className={j < lit ? 'is-lit' : ''}>
                {c}
                {j < strip.length - 1 ? '  ' : ''}
              </tspan>
            ))}
          </text>
        </g>
        {/* the stopwatch */}
        <Stopwatch cx={455} cy={120} fraction={seconds / limit} over={seconds > limit} value={`${formatSceneNumber(seconds)} s`} under={`of ${formatSceneNumber(limit)} s`} caption="judge stopwatch" anchor="timer" />
        {shown && (
          <text className="iso-text is-dim" x={512} y={206} textAnchor="end">
            {shown.label}, N = {formatSceneNumber(shown.n)}: {formatSceneNumber(shown.iterations)} iterations
          </text>
        )}
        {/* the verdict stamp */}
        <g className={`mach3__verdict ${verdict ? (VERDICT_TONE[verdict] ?? '') : 'is-none'}`} data-anchor="verdict">
          <rect x={340} y={322} width={172} height={40} rx={12} />
          <text x={426} y={347} textAnchor="middle">
            {verdict ? (verdict === 'TLE' ? '! TLE' : verdict === 'works' ? '✓ works' : `? ${verdict}`) : 'no verdict yet'}
          </text>
        </g>
      </svg>
      {beat.do === 'tryIt' && <TryIt args={beat.args ?? {}} insPerIter={k} hz={hz} onRun={setTried} />}
    </div>
  );
}

function TryIt({ args, insPerIter, hz, onRun }: { args: Record<string, unknown>; insPerIter: number; hz: number; onRun: (r: { label: string; n: number; iterations: number; seconds: number }) => void }) {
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
    </div>
  );
}
