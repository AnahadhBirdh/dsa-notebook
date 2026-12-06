// `algo-race` (interactive, own controls; for `extraOnly` steps): the two codes from the notes
// counting the factors of N side by side (docs/LESSON_FORMAT.md).
//   defaultN, animateUpTo, maxExponent
//
// Small N (1 … animateUpTo, typed in): both codes run as live strips, one iteration per tick,
//   showing iterations and c for each. The pairs code finishes first.
// N = 10^k (slider, k up to maxExponent): too big to animate, so numbers only: iterations
//   (N vs √N) and the time at 10^8 iterations/sec, on the same log bars as time-compare.
// Both sides must agree on c; the agreement is shown.

import { useEffect, useId, useMemo, useState } from 'react';
import {
  bruteScan,
  countFactors,
  countFactorsOfPowerOfTen,
  ITERATIONS_PER_SECOND,
  iterationFrames,
  iterationsForPowerOfTen,
  pairsFound,
  pairsScan,
  type ScanStep,
} from '../../lib/factors';
import { formatDuration, logDomain } from '../../lib/logScale';
import { algoRace } from '../../lib/narration';
import { NarrationBox } from '../guide/NarrationBox';
import type { AlgoRaceDiagram as AlgoRaceData } from '../../types/lesson';
import { MathText } from '../lesson/MathText';
import { usePrefersReducedMotion } from './animation/usePrefersReducedMotion';
import { LogAxis, LogBar } from './LogScale';
import { pairOfCell } from './pairColors';
import { PairsFoundRow } from './PairsFound';
import { IsoStrip } from '../scenes/IsoStrip';

type Mode = { kind: 'small'; n: number } | { kind: 'power'; k: number };

export function AlgoRaceDiagram({ diagram }: { diagram: AlgoRaceData }) {
  const { defaultN, animateUpTo, maxExponent } = diagram;
  const [mode, setMode] = useState<Mode>({ kind: 'small', n: Math.min(defaultN, animateUpTo) });
  const [typed, setTyped] = useState(String(Math.min(defaultN, animateUpTo)));
  const [k, setK] = useState(Math.min(9, maxExponent));
  const inputId = useId();
  const sliderId = useId();

  const typedN = Number(typed);
  const typedValid = Number.isInteger(typedN) && typedN >= 1 && typedN <= animateUpTo;

  return (
    <div className="race">
      <div className="race__inputs">
        <div className="race__field">
          <label htmlFor={inputId}>N =</label>
          <input
            id={inputId}
            type="number"
            inputMode="numeric"
            min={1}
            max={animateUpTo}
            value={typed}
            aria-describedby={`${inputId}-hint`}
            aria-invalid={!typedValid}
            onChange={(e) => {
              setTyped(e.target.value);
              const v = Number(e.target.value);
              if (Number.isInteger(v) && v >= 1 && v <= animateUpTo) setMode({ kind: 'small', n: v });
            }}
            onFocus={() => typedValid && setMode({ kind: 'small', n: typedN })}
          />
          <span id={`${inputId}-hint`} className={`race__hint${typedValid ? '' : ' is-error'}`}>
            {typedValid ? `1 to ${animateUpTo}: watch both run` : `Type a whole number from 1 to ${animateUpTo}`}
          </span>
        </div>
        <div className="race__field">
          <label htmlFor={sliderId}>
            or N = <MathText text={`10^${k}`} />
          </label>
          <input
            id={sliderId}
            type="range"
            min={1}
            max={maxExponent}
            value={k}
            aria-valuetext={`10 to the power ${k}`}
            onChange={(e) => {
              const v = Number(e.target.value);
              setK(v);
              setMode({ kind: 'power', k: v });
            }}
            onPointerDown={() => setMode({ kind: 'power', k })}
            onKeyDown={() => setMode({ kind: 'power', k })}
          />
          <span className="race__hint">too big to animate: numbers only</span>
        </div>
      </div>

      {mode.kind === 'small' ? <LiveRace key={mode.n} n={mode.n} /> : <PowerRace k={mode.k} />}
    </div>
  );
}

// ---------- small N: both codes run, one iteration per tick ----------

function LiveRace({ n }: { n: number }) {
  const reduced = usePrefersReducedMotion();
  const brute = useMemo(() => iterationFrames(bruteScan(n)), [n]);
  const pairs = useMemo(() => iterationFrames(pairsScan(n)), [n]);
  const total = Math.max(brute.length, pairs.length);
  const [tick, setTick] = useState(reduced ? total - 1 : 0);
  const [running, setRunning] = useState(!reduced);
  // About 6 seconds for the slow code, whatever N is (40 – 400 ms per iteration).
  const interval = Math.min(400, Math.max(40, 6000 / total));
  const done = tick >= total - 1;

  useEffect(() => {
    if (!running || done) return;
    const timer = window.setTimeout(() => setTick((t) => Math.min(t + 1, total - 1)), interval);
    return () => window.clearTimeout(timer);
  }, [running, done, tick, total, interval]);

  const b = brute[Math.min(tick, brute.length - 1)];
  const p = pairs[Math.min(tick, pairs.length - 1)];
  const bDone = tick >= brute.length - 1;
  const pDone = tick >= pairs.length - 1;
  const bFinal = brute[brute.length - 1];
  const pFinal = pairs[pairs.length - 1];

  return (
    <div className="race__live">
      <div className="race__buttons">
        <button type="button" className="nav-btn nav-btn--primary" onClick={() => (done ? (setTick(0), setRunning(true)) : setRunning(!running))}>
          {done ? 'Run again' : running ? 'Pause' : 'Play'}
        </button>
        <button type="button" className="nav-btn" onClick={() => { setTick(0); setRunning(false); }}>
          Reset
        </button>
        <button type="button" className="nav-btn" onClick={() => { setTick(total - 1); setRunning(false); }}>
          Skip to end
        </button>
      </div>
      <div className="race__lanes">
        {b && <Lane title="countfactor: i = 1 … N" n={n} step={b} done={bDone} mode="brute" />}
        {p && <Lane title="countFactorsOpt: i·i ≤ N" n={n} step={p} done={pDone} mode="pairs" winner={pDone && !bDone} />}
      </div>
      {b && p && (
        <NarrationBox
          text={algoRace({ n, i1: b.iterations, c1: b.c, i2: p.iterations, c2: p.c, done1: bDone, done2: pDone })}
          flashKey={`${bDone}-${pDone}`}
          live={pDone}
        />
      )}
      <p className="race__verdict">
        {done && bFinal && pFinal
          ? bFinal.c === pFinal.c
            ? `✓ Both codes agree: c = ${pFinal.c}. countFactorsOpt needed ${pFinal.iterations} iterations, countfactor ${bFinal.iterations}.`
            : `✗ The codes disagree (${bFinal.c} vs ${pFinal.c}).`
          : pDone && !bDone
            ? `countFactorsOpt is done after ${p?.iterations} iterations; countfactor is still running…`
            : ''}
      </p>
    </div>
  );
}

interface LaneProps {
  title: string;
  n: number;
  step: ScanStep;
  done: boolean;
  mode: 'brute' | 'pairs';
  winner?: boolean;
}

function Lane({ title, n, step, done, mode, winner = false }: LaneProps) {
  const lit = new Set(step.lit);
  const sqrtN = Math.sqrt(n);
  // The pairs code: i and n/i share a numbered, coloured badge (same as factor-scan).
  const pairs = mode === 'pairs' ? pairsFound(step, n) : [];
  const pairOf = pairOfCell(pairs);
  return (
    <section className={`race-lane${done ? ' is-done' : ''}`} aria-label={title}>
      <p className="race-lane__title">
        <code>{title}</code>
        {done && <span className="race-lane__done">{winner ? '✓ finished first' : '✓ done'}</span>}
      </p>
      {/* UI v2.4: each code's numbers as a 3D strip (factors rise and turn green, i is the cube) */}
      <IsoStrip
        items={Array.from({ length: n }, (_, idx) => {
          const k = idx + 1;
          const isLit = lit.has(k);
          const faded = mode === 'pairs' && k > sqrtN && !isLit;
          const pair = pairOf.get(k);
          return { top: String(k), tone: isLit ? 'good' : faded ? 'faded' : !done && step.i !== null && k < step.i ? 'done' : 'later', raise: isLit ? 1 : 0, badge: pair ? String(pair.index + 1) : undefined };
        })}
        perRow={n > 24 ? 12 : n > 12 ? Math.ceil(n / 2) : n}
        cursor={!done && step.i !== null && step.i <= n ? step.i - 1 : null}
        cursorLabel="i"
        height={320}
        label={`${title}: numbers 1 to ${n}, factors found ${step.lit.join(', ') || 'none'}`}
      />
      {mode === 'pairs' && <PairsFoundRow pairs={pairs} />}
      <p className="race-lane__counters">
        <span>
          iterations: <strong>{step.iterations}</strong>
        </span>{' '}
        <span>
          c = <strong>{step.c}</strong>
        </span>
      </p>
    </section>
  );
}

// ---------- N = 10^k: numbers only ----------

function PowerRace({ k }: { k: number }) {
  const { brute, pairs } = iterationsForPowerOfTen(k);
  const bruteSec = brute / ITERATIONS_PER_SECOND;
  const pairsSec = pairs / ITERATIONS_PER_SECOND;
  const domain = logDomain([bruteSec, pairsSec]);
  const c = countFactorsOfPowerOfTen(k);
  // Up to 10^12 the pairs code itself is quick enough to run here as a check (≤ 10^6 loops).
  const checked = k <= 12 ? countFactors(10 ** k) : null;
  const pairsText = k % 2 === 0 ? `10^${k / 2}` : pairs.toLocaleString('en');

  return (
    <div className="race__power">
      <div className="race-row">
        <p className="race-row__name">
          <code>countfactor</code>: N iterations
        </p>
        <p className="race-row__facts">
          <MathText text={`10^${k}`} /> iterations → <strong>{formatDuration(bruteSec)}</strong>
        </p>
        <LogBar seconds={bruteSec} domain={domain} grown tone="slow" />
      </div>
      <div className="race-row">
        <p className="race-row__name">
          <code>countFactorsOpt</code>: √N iterations
        </p>
        <p className="race-row__facts">
          <MathText text={pairsText} /> iterations → <strong>{formatDuration(pairsSec)}</strong>
        </p>
        <LogBar seconds={pairsSec} domain={domain} grown tone="fast" />
      </div>
      <LogAxis domain={domain} />
      {/* The "both finished" template, with the rounds written as powers of ten. */}
      <NarrationBox text={`Both found **${c}** factors. Rounds: 10^${k} vs ${pairsText}.`} flashKey={k} />
      <p className="race__verdict">
        ✓ Both codes give the same answer: c = {c}
        {checked !== null
          ? checked === c
            ? ' (checked by running countFactorsOpt here).'
            : ` ✗ check failed (${checked}).`
          : <> (from <MathText text={`10^${k} = 2^${k} × 5^${k}`} />, so ({k}+1)·({k}+1) factors).</>}
        {' '}Time at <MathText text="10^8" /> iterations / sec.
      </p>
    </div>
  );
}
