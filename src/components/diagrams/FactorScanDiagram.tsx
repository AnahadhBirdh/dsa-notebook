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
// UI v2.5: the scene is the 3D strip only (the flat strip and the Table view are gone).

import { useEffect, useMemo } from 'react';
import { useCodeHighlight } from '../../lib/codeHighlight';
import { pairsFound, scanCodeLine, type ScanStep } from '../../lib/factors';
import { factorScanFrames, isFineScan } from '../../lib/narration';
import { scanVariables } from '../../lib/variables';
import type { FactorScanDiagram as FactorScanData } from '../../types/lesson';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { pairOfCell } from './pairColors';
import { PairsFoundRow } from './PairsFound';
import { useFrames } from './animation/useFrames';
import { useDiagramContext, useNarration } from './diagramContext';
import { IsoStrip, type StripItem } from '../scenes/IsoStrip';


export function FactorScanDiagram({ diagram }: { diagram: FactorScanData }) {
  const { n, mode, codeSync } = diagram;
  const context = useDiagramContext();
  const synced = context !== null && isFineScan(diagram, context.step);
  const { frames: scanFrames } = useMemo(() => factorScanFrames(n, mode, synced), [n, mode, synced]);
  const narration = useNarration(diagram);
  const frames = useFrames(scanFrames.length, diagram.animation);
  const step = scanFrames[frames.frame]?.step ?? scanFrames[0]?.step;
  const prevStep = frames.frame > 0 ? (scanFrames[frames.frame - 1]?.step ?? null) : null;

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

  // UI v2.4: a 3D number strip (factor tiles rise and turn green, i walks as a cube)
  if (!step) return null;
  const tiles = [
    { label: 'ITERATIONS', value: String(step.iterations) },
    { label: 'c (FACTORS)', value: String(step.c) },
    { label: 'i', value: step.i === null ? '—' : String(step.i), note: step.remainder !== null ? `${n} % ${step.i} = ${step.remainder}` : undefined },
  ];
  return (
    <AnimatedDiagram frames={frames} narration={narration[frames.frame]} tiles={tiles}>
      <ScanStrip3D n={n} mode={mode} step={step} />
      {mode === 'pairs' && <PairsFoundRow pairs={pairsFound(step, n)} instant={frames.reducedMotion} />}
    </AnimatedDiagram>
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
