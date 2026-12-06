// `factor-pairs` (animated, computed): the factor pairs (i, n/i) of n, computed by
// src/lib/factors.ts (docs/LESSON_FORMAT.md).
//   n (1…10,000), view: "arcs" | "table", focus? (a factor whose pair is emphasized)
//
// arcs   the factors on a line in increasing order (evenly spaced); one arc per frame, from the
//        outside in (1 ↔ n first). A square's middle factor gets a small loop. The focus pair
//        gets a thicker arc and "i = …, N/i = …".
// table  rows "i | ≤ or > | n/i" for every factor i, one row per frame. Rows with i ≤ n/i sit in
//        a green block, rows with i > n/i are red. A last frame joins each red row to the green
//        row with the same pair (e.g. 6 > 4 ↔ 4 ≤ 6).

import { motion } from 'motion/react';
import { useMemo } from 'react';
import { factorPairs, factors } from '../../lib/factors';
import type { FactorPairsDiagram as FactorPairsData } from '../../types/lesson';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { transitionFor, useFrames, type Frames } from './animation/useFrames';
import { useNarration } from './diagramContext';
import { SvgDiagram } from './SvgDiagram';

export function FactorPairsDiagram({ diagram }: { diagram: FactorPairsData }) {
  const all = useMemo(() => factors(diagram.n), [diagram.n]);
  const pairs = useMemo(() => factorPairs(diagram.n), [diagram.n]);
  const narration = useNarration(diagram);
  const frames = useFrames(narration.length, diagram.animation);

  const tiles = [
    { label: 'PAIRS FOUND', value: frames.isLast ? String(pairs.length) : '…' },
    { label: 'FACTORS', value: frames.isLast ? String(all.length) : '…' },
  ];
  return (
    <AnimatedDiagram frames={frames} narration={narration[frames.frame]} tiles={tiles}>
      {diagram.view === 'arcs' ? (
        <Arcs n={diagram.n} all={all} pairs={pairs} focus={diagram.focus} frames={frames} />
      ) : (
        <Table n={diagram.n} all={all} focus={diagram.focus} frames={frames} />
      )}
    </AnimatedDiagram>
  );
}

interface ViewProps {
  n: number;
  all: number[];
  focus?: number;
  frames: Frames;
}

// ---------- arcs ----------

function Arcs({ n, all, pairs, focus, frames }: ViewProps & { pairs: [number, number][] }) {
  const STEP = 64;
  const PAD = 40;
  const W = Math.max(360, PAD * 2 + (all.length - 1) * STEP);
  const span = (all.length - 1) * STEP;
  const lineY = 40 + Math.max(60, span * 0.42);
  const H = lineY + 50;
  const x = (factor: number) => PAD + all.indexOf(factor) * STEP + (W - PAD * 2 - span) / 2;
  const shown = pairs.slice(0, frames.frame + 1);
  const focusPair = focus === undefined ? undefined : pairs.find(([a, b]) => a === focus || b === focus);

  const label =
    `Factors of ${n}: ${all.join(', ')}. Pairs: ` + pairs.map(([a, b]) => `${a} and ${b}`).join(', ') +
    (focusPair ? `. Focus: i = ${focus}, N/i = ${n / (focus ?? 1)}` : '');

  return (
    <SvgDiagram width={W} height={H} label={label}>
      <line className="fpairs-axis" x1={PAD - 20} y1={lineY} x2={W - PAD + 20} y2={lineY} />
      {shown.map(([a, b], k) => {
        const isFocus = focusPair !== undefined && focusPair[0] === a;
        const x1 = x(a);
        const x2 = x(b);
        const height = a === b ? 0 : 24 + (x2 - x1) * 0.42;
        const d =
          a === b
            ? `M ${x1 - 8} ${lineY - 10} C ${x1 - 26} ${lineY - 52}, ${x1 + 26} ${lineY - 52}, ${x1 + 8} ${lineY - 10}`
            : `M ${x1} ${lineY - 10} C ${x1} ${lineY - 10 - height}, ${x2} ${lineY - 10 - height}, ${x2} ${lineY - 10}`;
        return (
          <g key={a} {...(k === shown.length - 1 ? { 'data-bubble-anchor': '' } : {})}>
            <motion.path
              className={`fpairs-arc${isFocus ? ' is-focus' : ''}`}
              d={d}
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={transitionFor(frames, { duration: 0.45, ease: 'easeOut' })}
            />
            {isFocus && (
              <text className="fpairs-focus-label" x={(x1 + x2) / 2} y={lineY - 10 - height * 0.75 - 10}>
                i = {a === focus ? a : b}, N/i = {n / (focus ?? 1)}
              </text>
            )}
            {k === shown.length - 1 && <title>{`${a} × ${b} = ${n}`}</title>}
          </g>
        );
      })}
      {all.map((factor) => {
        const inShownPair = shown.some(([a, b]) => a === factor || b === factor);
        return (
          <g key={factor} className={`fpairs-dot${inShownPair ? ' is-paired' : ''}`}>
            <circle cx={x(factor)} cy={lineY} r={9} />
            <text x={x(factor)} y={lineY + 30}>
              {factor}
            </text>
          </g>
        );
      })}
    </SvgDiagram>
  );
}

// ---------- table ----------

function Table({ n, all, focus, frames }: ViewProps) {
  const ROW = 36;
  const TOP = 40;
  const COL_I = 70;
  const COL_SIGN = 130;
  const COL_J = 190;
  const LINE_X = 250;
  const W = focus !== undefined ? 400 : 350; // room for the focus label; otherwise no empty band on the right (UI v2.4 fill)
  const H = TOP + all.length * ROW + 16;
  const rowY = (r: number) => TOP + r * ROW;
  const greenRows = all.filter((i) => i <= n / i).length;
  const shownRows = Math.min(frames.frame + 1, all.length);
  const joinFrame = frames.frame >= all.length; // the extra last frame
  const fade = transitionFor(frames, { duration: 0.3 });

  const label =
    `Factors of ${n} as rows i and N/i: ` +
    all.map((i) => `${i} ${i <= n / i ? '≤' : '>'} ${n / i}`).join(', ');

  return (
    <SvgDiagram width={W} height={H} label={label}>
      <text className="fpairs-head" x={COL_I} y={TOP - 14}>
        i
      </text>
      <text className="fpairs-head" x={COL_J} y={TOP - 14}>
        N/i
      </text>

      {/* The green block behind the rows where i ≤ N/i */}
      <motion.rect
        className="fpairs-green"
        x={COL_I - 40}
        y={rowY(0)}
        width={COL_J - COL_I + 80}
        height={greenRows * ROW}
        rx={10}
        initial={false}
        animate={{ opacity: shownRows > 0 ? 1 : 0 }}
        transition={fade}
      />

      {all.map((i, r) => {
        const j = n / i;
        const green = i <= j;
        const visible = r < shownRows;
        const isFocus = focus !== undefined && (i === focus || j === focus) && green;
        return (
          <motion.g
            key={i}
            {...(!joinFrame && r === shownRows - 1 ? { 'data-bubble-anchor': '' } : {})}
            className={`fpairs-row ${green ? 'is-green' : 'is-red'}${isFocus ? ' is-focus' : ''}`}
            initial={false}
            animate={{ opacity: visible ? 1 : 0 }}
            transition={fade}
            aria-hidden={!visible}
          >
            {!green && <rect className="fpairs-red-bg" x={COL_I - 40} y={rowY(r) + 2} width={COL_J - COL_I + 80} height={ROW - 4} rx={8} />}
            <text x={COL_I} y={rowY(r) + ROW / 2}>
              {i}
            </text>
            <text className="fpairs-sign" x={COL_SIGN} y={rowY(r) + ROW / 2}>
              {green ? '≤' : '>'}
            </text>
            <text x={COL_J} y={rowY(r) + ROW / 2}>
              {j}
            </text>
            {isFocus && (
              <text className="fpairs-focus-label" x={COL_J + 50} y={rowY(r) + ROW / 2} textAnchor="start">
                i = {focus}, N/i = {n / focus}
              </text>
            )}
          </motion.g>
        );
      })}

      {/* Last frame: join each red row (i > N/i) to the green row with the same pair. */}
      {joinFrame &&
        all.map((i, r) => {
          const j = n / i;
          if (i <= j) return null;
          const partnerRow = all.indexOf(j);
          const y1 = rowY(r) + ROW / 2;
          const y2 = rowY(partnerRow) + ROW / 2;
          const reach = LINE_X + 14 + (r - greenRows) * 14;
          return (
            <motion.path
              key={i}
              className="fpairs-join"
              {...(joinFrame ? { 'data-bubble-anchor': '' } : {})}
              d={`M ${COL_J + 24} ${y1} C ${reach} ${y1}, ${reach} ${y2}, ${COL_J + 24} ${y2}`}
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={transitionFor(frames, { duration: 0.5, delay: (r - greenRows) * 0.05 })}
            />
          );
        })}
    </SvgDiagram>
  );
}
