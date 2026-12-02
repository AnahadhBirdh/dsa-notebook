// `factor-scan` (animated, computed): a strip of the numbers 1…n with a pointer i moving along
// it, a counter c and an iteration counter (docs/LESSON_FORMAT.md). All values are computed by
// src/lib/factors.ts (real n % i), never typed in.
//   n (1…64), mode: "brute" | "pairs", highlightEnds?, codeSync?
//
// Frames:
//   - without code: one frame per loop iteration (pointer, n % i, c), then the final frame.
//   - with codeSync: the finer steps of the code (init → loop → check → count … → return), and
//     on every frame the step's code panel highlights the matching line (see codeSync below).
// pairs mode: cells above √n are faded; a factor i lights i AND n/i. The two get the same
// numbered, coloured badge and a chip in the "Pairs found" row under the strip. An arc joins
// them only when they are on the same row (long arcs across a wrapped strip are hard to read).
//
// Layout math: drawn at the panel's real width (1 SVG unit = 1 px), so cells keep their size
// on phones. cellsPerRow = ⌊(width − 2·PAD) / CELL⌋; cell k (1-based) sits at
// col = (k−1) mod perRow, row = ⌊(k−1) / perRow⌋.

import { motion } from 'motion/react';
import { useEffect, useMemo } from 'react';
import { useCodeHighlight } from '../../lib/codeHighlight';
import { bruteScan, iterationFrames, pairsFound, pairsScan, type ScanStep } from '../../lib/factors';
import type { CodeSync, FactorScanDiagram as FactorScanData } from '../../types/lesson';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { pairClass, pairOfCell } from './pairColors';
import { PairsFoundRow } from './PairsFound';
import { transitionFor, useFrames, type Frames } from './animation/useFrames';
import { SvgDiagram } from './SvgDiagram';
import { useElementWidth } from './useElementWidth';

const PAD = 6;
const ROW_GAP = 30; // room between rows for arcs / the "always factors" label
const TOP = 44; // room above the first row for arcs and the pointer

interface FactorScanProps {
  diagram: FactorScanData;
  /** The step shows code: play the fine-grained steps and drive codeSync. */
  hasCode: boolean;
}

export function FactorScanDiagram({ diagram, hasCode }: FactorScanProps) {
  const { n, mode, codeSync } = diagram;
  const synced = hasCode && codeSync !== undefined;
  const scan = useMemo(() => (mode === 'brute' ? bruteScan(n) : pairsScan(n)), [n, mode]);
  const steps = useMemo(() => (synced ? scan.steps : iterationFrames(scan)), [scan, synced]);
  const frames = useFrames(steps.length, diagram.animation);
  const step = steps[frames.frame] ?? steps[0];
  const [ref, panelWidth] = useElementWidth<HTMLDivElement>();

  // codeSync: tell the step panel which code line belongs to this frame.
  const { setLine } = useCodeHighlight();
  const line = synced && step ? lineFor(step, codeSync) : null;
  useEffect(() => {
    setLine(line);
  }, [line, setLine]);
  useEffect(() => () => setLine(null), [setLine]);

  if (!step) return null;
  const isEnd = step.phase === 'return' || step.phase === 'stop';

  return (
    <AnimatedDiagram frames={frames}>
      <div className="fscan" ref={ref}>
        {panelWidth !== null && (
          <Strip n={n} mode={mode} step={step} width={panelWidth} frames={frames} highlightEnds={diagram.highlightEnds === true} isEnd={isEnd} />
        )}
        {mode === 'pairs' && <PairsFoundRow pairs={pairsFound(step, n)} instant={frames.reducedMotion} />}
        <Readout n={n} mode={mode} step={step} finalC={scan.c} />
      </div>
    </AnimatedDiagram>
  );
}

/** Which code line a step highlights. The loop's last test (i·i > n, "stop") is the loop line. */
function lineFor(step: ScanStep, sync: CodeSync | undefined): number | null {
  if (!sync) return null;
  const key = step.phase === 'stop' ? 'loop' : step.phase;
  return sync[key] ?? null;
}

interface StripProps {
  n: number;
  mode: 'brute' | 'pairs';
  step: ScanStep;
  width: number;
  frames: Frames;
  highlightEnds: boolean;
  isEnd: boolean;
}

function Strip({ n, mode, step, width, frames, highlightEnds, isEnd }: StripProps) {
  const W = Math.max(240, Math.round(width));
  const cell = W < 480 ? 34 : 42;
  const perRow = Math.max(1, Math.min(n, Math.floor((W - PAD * 2) / cell)));
  const rows = Math.ceil(n / perRow);
  const rowW = perRow * cell;
  const left = (W - rowW) / 2;
  const H = TOP + rows * cell + (rows - 1) * ROW_GAP + (highlightEnds ? 26 : 10);
  const pos = (k: number) => {
    const col = (k - 1) % perRow;
    const row = Math.floor((k - 1) / perRow);
    return { x: left + col * cell, y: TOP + row * (cell + ROW_GAP) };
  };
  const lit = new Set(step.lit);
  const sqrtN = Math.sqrt(n);
  const move = transitionFor(frames, { duration: 0.25, ease: 'easeOut' });
  const pointer = step.i !== null && step.i <= n ? pos(step.i) : null;

  // pairs mode: each pair's badge, and an arc only for pairs whose two cells share a row.
  const pairs = mode === 'pairs' ? pairsFound(step, n) : [];
  const pairOf = pairOfCell(pairs);
  const arcs = pairs.filter((p) => pos(p.i).y === pos(p.partner).y).map((p) => p.i);

  return (
    <SvgDiagram width={W} height={H} label={`Numbers 1 to ${n}; factors found so far: ${step.lit.join(', ') || 'none'}`}>
      {/* Arcs (same-row pairs only) are drawn first, behind the cells. */}
      {arcs.map((i) => {
        const partner = n / i;
        const a = pos(i);
        const b = pos(partner);
        const ax = a.x + cell / 2;
        const bx = b.x + cell / 2;
        const d =
          i === partner
            ? `M ${ax - 8} ${a.y} C ${ax - 22} ${a.y - 30}, ${ax + 22} ${a.y - 30}, ${ax + 8} ${a.y}`
            : `M ${ax} ${a.y} Q ${(ax + bx) / 2} ${a.y - 22 - Math.abs(bx - ax) * 0.12} ${bx} ${b.y}`;
        return (
          <motion.path
            key={i}
            className={`fscan-arc ${pairClass(pairOf.get(i)?.index ?? 0)}`}
            d={d}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={transitionFor(frames, { duration: 0.35 })}
          />
        );
      })}

      {Array.from({ length: n }, (_, idx) => {
        const k = idx + 1;
        const { x, y } = pos(k);
        const faded = mode === 'pairs' && k > sqrtN && !lit.has(k);
        const isEndCell = highlightEnds && (k === 1 || k === n);
        const pair = pairOf.get(k);
        return (
          <g key={k} className={`fscan-cell${lit.has(k) ? ' is-lit' : ''}${faded ? ' is-faded' : ''}`}>
            <rect x={x + 2} y={y} width={cell - 4} height={cell} rx={8} />
            <text x={x + cell / 2} y={y + cell / 2}>
              {k}
            </text>
            {pair && (
              <g className={`fscan-badge ${pairClass(pair.index)}`}>
                <circle cx={x + cell - 4} cy={y + 2} r={10} />
                <text x={x + cell - 4} y={y + 2.5}>
                  {pair.index + 1}
                </text>
              </g>
            )}
            {isEndCell && (
              <>
                <rect className="fscan-end-ring" x={x - 1} y={y - 3} width={cell + 2} height={cell + 6} rx={11} />
                <text className="fscan-end-label" x={x + cell / 2} y={y + cell + 16}>
                  always factors
                </text>
              </>
            )}
          </g>
        );
      })}

      {pointer && !isEnd && (
        <motion.g initial={false} animate={{ x: pointer.x + cell / 2, y: pointer.y }} transition={move}>
          <path className="fscan-pointer" d="M -7 -14 L 7 -14 L 0 -4 Z" />
          <text className="fscan-pointer__label" x={0} y={-20}>
            i
          </text>
        </motion.g>
      )}
      {pointer && (
        <motion.rect
          className="fscan-current"
          initial={false}
          animate={{ x: pointer.x + 1, y: pointer.y - 1 }}
          width={cell - 2}
          height={cell + 2}
          rx={9}
          transition={move}
        />
      )}
    </SvgDiagram>
  );
}

interface ReadoutProps {
  n: number;
  mode: 'brute' | 'pairs';
  step: ScanStep;
  finalC: number;
}

/** The text under the strip: what the code is doing right now, c and the iteration count. */
function Readout({ n, mode, step, finalC }: ReadoutProps) {
  const { phase, i, remainder, partner, square } = step;
  let what: string;
  let good: boolean | null = null;

  if (phase === 'init') {
    what = 'c = 0. Start the loop at i = 1.';
  } else if (phase === 'return') {
    what = `return c → ${finalC}`;
    good = true;
  } else if (phase === 'stop') {
    what = `i = ${i}: i*i = ${square} > ${n} → stop. return c → ${finalC}`;
    good = true;
  } else if (mode === 'brute') {
    if (phase === 'loop' || remainder === null) what = `i = ${i}`;
    else if (remainder === 0) {
      // "c += 1" only once the count line has run (in the code view, check comes first).
      what = `${n} % ${i} = 0 → ${i} is a factor${phase === 'count' ? ', c += 1' : ''}`;
      good = true;
    } else {
      what = `${n} % ${i} = ${remainder} → not a factor`;
      good = false;
    }
  } else {
    const loopPart = `i = ${i}: i*i = ${square} ≤ ${n} ✓`;
    if (phase === 'loop' || remainder === null) what = loopPart;
    else if (remainder !== 0) {
      what = `${loopPart}; ${n} % ${i} = ${remainder} → not a factor`;
      good = false;
    } else if (phase === 'check') {
      what = `${loopPart}; ${n} % ${i} = 0`;
    } else if (i === partner) {
      what = `${n} % ${i} = 0; i == N/i (${i} == ${partner}) → c += 1`;
      good = true;
    } else {
      what = `${n} % ${i} = 0 → ${i} & ${partner} are factors, c += 2`;
      good = true;
    }
  }

  return (
    <div className="fscan-readout">
      <p className={`fscan-readout__what${good === true ? ' is-good' : good === false ? ' is-bad' : ''}`}>{what}</p>
      <p className="fscan-readout__counters">
        <span>
          c = <strong>{step.c}</strong>
        </span>{' '}
        <span>
          iterations: <strong>{step.iterations}</strong>
        </span>
      </p>
    </div>
  );
}
