// `factor-scan` (animated, computed): a strip of the numbers 1…n with a pointer i moving along
// it, a counter c and an iteration counter (docs/LESSON_FORMAT.md). All values are computed by
// src/lib/factors.ts (real n % i), never typed in.
//   n (1…64), mode: "brute" | "pairs", highlightEnds?, codeSync?
//
// Frames and narration come from src/lib/narration.ts (factorScanFrames):
//   - without code: one frame per loop round; the narration joins that round's sentences.
//   - with codeSync (code steps): one event per frame (init → loop → check → count … → return).
//     On every frame the step's code panel highlights the matching line, and the Variables panel
//     shows N, i, c, N % i (and i*i in pairs mode).
// How codeSync knows the line: each frame is one scan step whose `phase` says which part of the
// code just ran (init, start, loop, check, count, countOne, countTwo, update, stop, return);
// scanCodeLine (src/lib/factors.ts) maps it to a line of step.code. One code event per frame.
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
import { pairsFound, scanCodeLine, type ScanStep } from '../../lib/factors';
import { factorScanFrames, isFineScan } from '../../lib/narration';
import { scanVariables } from '../../lib/variables';
import type { FactorScanDiagram as FactorScanData } from '../../types/lesson';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { pairClass, pairOfCell } from './pairColors';
import { PairsFoundRow } from './PairsFound';
import { transitionFor, useFrames, type Frames } from './animation/useFrames';
import { useDiagramContext, useNarration } from './diagramContext';
import { SvgDiagram } from './SvgDiagram';
import { useElementWidth } from './useElementWidth';
import { IsoStrip, type StripItem } from '../scenes/IsoStrip';
import { useSceneTable } from './animation/useSceneTable';

const PAD = 6;
const ROW_GAP = 30; // room between rows for arcs / the "always factors" label
const TOP = 44; // room above the first row for arcs and the pointer

export function FactorScanDiagram({ diagram }: { diagram: FactorScanData }) {
  const { n, mode, codeSync } = diagram;
  const context = useDiagramContext();
  const synced = context !== null && isFineScan(diagram, context.step);
  const { scan, frames: scanFrames } = useMemo(() => factorScanFrames(n, mode, synced), [n, mode, synced]);
  const narration = useNarration(diagram);
  const frames = useFrames(scanFrames.length, diagram.animation);
  const step = scanFrames[frames.frame]?.step ?? scanFrames[0]?.step;
  const prevStep = frames.frame > 0 ? (scanFrames[frames.frame - 1]?.step ?? null) : null;
  const [ref, panelWidth] = useElementWidth<HTMLDivElement>();

  // codeSync: tell the step panel which code line and which variables belong to this frame.
  const { setLine, setVariables } = useCodeHighlight();
  const line = synced && step ? scanCodeLine(step, codeSync) : null;
  const variables = useMemo(
    () => (synced && step ? scanVariables(n, mode, step, prevStep) : null),
    [synced, n, mode, step, prevStep],
  );
  useEffect(() => {
    setLine(line);
    setVariables(variables);
  }, [line, setLine, variables, setVariables]);
  useEffect(
    () => () => {
      setLine(null);
      setVariables(null);
    },
    [setLine, setVariables],
  );

  // UI v2.4: a 3D number strip (factor tiles rise and turn green, i walks as a cube); the flat
  // strip stays under Table
  const { table, switcher } = useSceneTable(true);
  if (!step) return null;
  const isEnd = step.phase === 'return' || step.phase === 'stop';
  const cChanged = prevStep !== null && prevStep.c !== step.c;
  const tiles = [
    { label: 'ITERATIONS', value: String(step.iterations) },
    { label: 'c (FACTORS)', value: String(step.c) },
    { label: 'i', value: step.i === null ? '—' : String(step.i), note: step.remainder !== null ? `${n} % ${step.i} = ${step.remainder}` : undefined },
  ];
  if (!table)
    return (
      <AnimatedDiagram frames={frames} narration={narration[frames.frame]} tiles={tiles}>
        {switcher}
        <ScanStrip3D n={n} mode={mode} step={step} />
        {mode === 'pairs' && <PairsFoundRow pairs={pairsFound(step, n)} instant={frames.reducedMotion} />}
      </AnimatedDiagram>
    );

  return (
    <AnimatedDiagram frames={frames} narration={narration[frames.frame]}>
      {switcher}
      <div className="fscan" ref={ref}>
        {panelWidth !== null && (
          <Strip n={n} mode={mode} step={step} width={panelWidth} frames={frames} highlightEnds={diagram.highlightEnds === true} isEnd={isEnd} />
        )}
        {mode === 'pairs' && <PairsFoundRow pairs={pairsFound(step, n)} instant={frames.reducedMotion} />}
        <Counters step={step} cChanged={cChanged} frame={frames.frame} total={scan.iterations} />
      </div>
    </AnimatedDiagram>
  );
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
  // the "always factors" labels sit under their cells: rows get room for them
  const gap = ROW_GAP + (highlightEnds ? 44 : 0);
  const H = TOP + rows * cell + (rows - 1) * gap + (highlightEnds ? 34 : 10);
  const pos = (k: number) => {
    const col = (k - 1) % perRow;
    const row = Math.floor((k - 1) / perRow);
    return { x: left + col * cell, y: TOP + row * (cell + gap) };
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
                {/* anchored on the cell's outer side (left half of the strip: from its left edge, right
                    half: to its right edge), so it always stays inside the picture */}
                <text className="fscan-end-label" x={x + cell / 2 < W / 2 ? x : x + cell} y={y + cell + 16} style={{ textAnchor: x + cell / 2 < W / 2 ? 'start' : 'end' }}>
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

/** c and the iteration count, under the strip. c flashes when it changes (with the bold words). */
function Counters({ step, cChanged, frame }: { step: ScanStep; cChanged: boolean; frame: number; total: number }) {
  return (
    <p className="fscan-readout__counters">
      <span key={cChanged ? `c-${frame}` : 'c'} className={cChanged ? 'flash' : undefined}>
        c = <strong>{step.c}</strong>
      </span>{' '}
      <span>
        iterations: <strong>{step.iterations}</strong>
      </span>
    </p>
  );
}

/** The numbers 1…n as a 3D strip: factors found so far rise and turn green; i is the cube. */
function ScanStrip3D({ n, mode, step }: { n: number; mode: 'brute' | 'pairs'; step: ScanStep }) {
  const lit = new Set(step.lit);
  const sqrtN = Math.sqrt(n);
  const pairOf = pairOfCell(mode === 'pairs' ? pairsFound(step, n) : []);
  const items: StripItem[] = Array.from({ length: n }, (_, k) => {
    const v = k + 1;
    const isLit = lit.has(v);
    const faded = mode === 'pairs' && v > sqrtN && !isLit;
    const pair = pairOf.get(v);
    return { top: String(v), tone: isLit ? 'good' : faded ? 'faded' : step.i !== null && v < step.i ? 'done' : 'later', raise: isLit ? 1 : 0, badge: pair ? String(pair.index + 1) : undefined };
  });
  const cursor = step.i !== null && step.i <= n ? step.i - 1 : null;
  return <IsoStrip items={items} perRow={n > 24 ? 12 : n > 12 ? Math.ceil(n / 2) : n} cursor={cursor} cursorLabel="i" height={400} label={`Numbers 1 to ${n}; factors found so far: ${step.lit.join(', ') || 'none'}`} />;
}
