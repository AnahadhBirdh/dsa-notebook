// `machine`: the CPU with its clock, the instruction chips of one iteration, the iteration counter,
// a timer bar with the dashed 1 s line, and the verdict stamp. A `tryIt` beat adds N and complexity
// pickers with a Run button; each run is computed like runCode (machineRun, verdictFor).
import { motion } from 'motion/react';
import { useState } from 'react';
import { formatSceneNumber } from '../../lib/formatSceneNumber';
import { pretty } from '../../lib/mathExpr';
import { machineRun, verdictFor } from '../../scenes/machine/machine';
import { transitionFor } from '../diagrams/animation/useFrames';
import type { SceneDrawProps } from './SceneView';

const VERDICT_CLASS: Record<string, string> = { works: 'is-works', 'might fail or pass': 'is-maybe', TLE: 'is-tle' };

export function MachineScene({ state, params, beat, frames }: SceneDrawProps) {
  const hz = (params.hz as number | undefined) ?? 1e9;
  const limit = (params.limitSec as number | undefined) ?? 1;
  const chips = params.instructions as string[];
  const k = state.insPerIter as number;
  const lit = state.chipsLit as number;
  const t = transitionFor(frames, { duration: 0.8, ease: 'easeOut' });
  const [tried, setTried] = useState<{ label: string; n: number; iterations: number; seconds: number } | null>(null);
  const shown = tried ?? (state.iterations !== null ? { label: String(state.label), n: state.n as number, iterations: state.iterations as number, seconds: state.seconds as number } : null);
  const seconds = tried ? tried.seconds : (state.seconds as number);
  const verdict = tried ? verdictFor(tried.seconds, limit) : (state.verdict as string | null);
  const max = 1.5 * limit;
  const width = Math.min(seconds, max) / max;
  const strip = Array.from({ length: Math.max(k, chips.length) }, (_, j) => chips[j % chips.length] ?? '·');
  return (
    <div className="mach">
      <div className="mach__top">
        <div className="mach__cpu" data-anchor="cpu">
          <span className="mach__label">CPU · {params.code ? String(params.code) : 'judge server'}</span>
          <strong>{formatSceneNumber(hz)}</strong> ticks / second
        </div>
        <div className="mach__counter" data-anchor="counter">
          <span className="mach__label">Clock</span>
          <motion.strong key={`t${String(state.ticks)}`} initial={{ opacity: 0.4 }} animate={{ opacity: 1 }} transition={t}>
            {formatSceneNumber(state.ticks as number)}
          </motion.strong>{' '}
          ticks · <strong>{formatSceneNumber(state.iters as number)}</strong> iterations
        </div>
      </div>
      <div className="mach__iteration" data-anchor="iteration" aria-label={`One iteration: ${k} instructions`}>
        <span className="mach__label">One iteration = {k} instructions</span>
        <div className="mach__chips">
          {strip.slice(0, k).map((c, j) => (
            <motion.span key={`${j}-${c}`} className={`mach__chip${j < lit ? ' is-lit' : ''}`} initial={false} animate={{ opacity: j < lit ? 1 : 0.45 }} transition={transitionFor(frames, { duration: 0.2, delay: j < lit ? j * 0.08 : 0 })}>
              {c}
            </motion.span>
          ))}
        </div>
      </div>
      <div className="mach__timer" data-anchor="timer">
        <span className="mach__label">Time{shown ? ` · ${shown.label}, N = ${formatSceneNumber(shown.n)}: ${formatSceneNumber(shown.iterations)} iterations` : ''}</span>
        <div className="mach__bar">
          <motion.span className={`mach__fill${seconds > limit ? ' is-over' : ''}`} initial={false} animate={{ width: `${width * 100}%` }} transition={t} />
          <span className="mach__line" style={{ left: `${(limit / max) * 100}%` }} aria-hidden="true" />
          <span className="mach__line-label" style={{ left: `${(limit / max) * 100}%` }}>
            {formatSceneNumber(limit)} s
          </span>
        </div>
        <span className="mach__seconds">{formatSceneNumber(seconds)} s</span>
      </div>
      <div className={`mach__verdict ${verdict ? (VERDICT_CLASS[verdict] ?? '') : ''}`} data-anchor="verdict">
        {verdict ? <strong>{verdict}</strong> : <span className="pg-muted">no verdict yet</span>}
      </div>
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
