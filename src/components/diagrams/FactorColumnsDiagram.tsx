// `factor-columns` (animated, narration computed): columns of factors side by side, one column per
// number (docs/LESSON_FORMAT.md).
//   columns     { number, factors (top to bottom), label? }[]   (empty → "a" / "b" placeholder)
//   highlight?  green highlighter on this factor in every column
//   result?     "gcd = result" badge
//   crossOut?   strike these factors in one column and show `reason` under it
//
// Frames (same as the narration template): 1 the first column's factors appear, 2 the second
// column's, 3 the common factors are marked (only with highlight or crossOut), 4 the result
// (only with result). Empty columns: 1 frame.

import { motion } from 'motion/react';
import type { FactorColumnsDiagram as FactorColumnsData } from '../../types/lesson';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { transitionFor, useFrames } from './animation/useFrames';
import { useNarration } from './diagramContext';
import { SvgDiagram } from './SvgDiagram';
import { wrapText } from './svgText';
import { IsoStrip, type StripItem } from '../scenes/IsoStrip';

const COL_W = 132;
const GAP = 44;
const PAD_X = 24;
const TOP = 12;
const TOKEN_W = 92;
const TOKEN_H = 36;
const ROW = 46;
const REASON_LINE = 18;
const RESULT_H = 46;
const EMPTY_ROWS = 3;


export function FactorColumnsDiagram({ diagram }: { diagram: FactorColumnsData }) {
  const { columns, highlight, result, crossOut } = diagram;
  const narration = useNarration(diagram);
  const frames = useFrames(narration.length, diagram.animation);
  const isEmpty = columns.length === 0;
  const n = isEmpty ? 2 : columns.length;

  // Which frame shows what.
  const marks = highlight !== undefined || crossOut !== undefined;
  const markFrame = columns.length;
  const resultFrame = columns.length + (marks ? 1 : 0);
  const showMarks = marks && frames.frame >= markFrame;
  const showResult = result !== undefined && frames.frame >= resultFrame;

  const hasLabels = columns.some((c) => c.label !== undefined);
  const tokensTop = TOP + (hasLabels ? 92 : 68);
  const rows = isEmpty ? EMPTY_ROWS : Math.max(1, ...columns.map((c) => c.factors.length));
  const columnBottom = tokensTop + rows * ROW;
  const reasonLines = crossOut ? wrapText(crossOut.reason, 16) : [];
  const reasonTop = columnBottom + 18;
  const resultTop = reasonTop + reasonLines.length * REASON_LINE + (reasonLines.length ? 14 : 0);
  const W = PAD_X * 2 + n * COL_W + (n - 1) * GAP;
  const H = result !== undefined ? resultTop + RESULT_H + 12 : resultTop;
  const centerX = (c: number) => PAD_X + c * (COL_W + GAP) + COL_W / 2;

  if (isEmpty) {
    return (
      <AnimatedDiagram frames={frames} narration={narration[frames.frame]}>
        <SvgDiagram width={W} height={H} label="Two empty columns, a and b, for their factors">
          {['a', 'b'].map((name, c) => (
            <motion.g
              key={name}
              {...(c === 0 ? { 'data-bubble-anchor': '' } : {})}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={transitionFor(frames, { duration: 0.25, delay: c * 0.08 })}
            >
              <rect className="d-col is-empty" x={centerX(c) - COL_W / 2} y={TOP} width={COL_W} height={columnBottom - TOP + 10} rx={16} />
              <text className="d-col-num is-var" x={centerX(c)} y={TOP + 44}>
                {name}
              </text>
              {Array.from({ length: EMPTY_ROWS }, (_, j) => (
                <rect key={j} className="d-token is-empty" x={centerX(c) - TOKEN_W / 2} y={tokensTop + j * ROW} width={TOKEN_W} height={TOKEN_H} rx={TOKEN_H / 2} />
              ))}
            </motion.g>
          ))}
        </SvgDiagram>
      </AnimatedDiagram>
    );
  }

  const label =
    columns.map((c) => `${c.number}${c.label ? ` (${c.label})` : ''}: factors ${c.factors.join(', ')}`).join('; ') +
    (highlight !== undefined ? `. Highlighted: ${highlight}` : '') +
    (crossOut ? `. Crossed out in ${columns[crossOut.column]?.number}: ${crossOut.factors.join(', ')} (${crossOut.reason})` : '') +
    (result !== undefined ? `. gcd = ${result}` : '');

  // UI v2.4: each number is a row of 3D factor tiles (its number first); the common factor rises
  // and turns green, crossed-out factors turn red; the result is a tile under the scene
  const per = 1 + Math.max(1, ...columns.map((c) => c.factors.length));
  const items: StripItem[] = columns.flatMap((column, c) => {
    const shown = frames.frame >= c;
    const crossed = showMarks && crossOut && crossOut.column === c ? crossOut.factors : [];
    const row: StripItem[] = [{ top: String(column.number), sub: column.label, tone: shown ? 'on' : 'later' }];
    column.factors.forEach((factor) => {
      const hi = showMarks && factor === highlight;
      row.push({ top: String(factor), tone: !shown ? 'blank' : crossed.includes(factor) ? 'bad' : hi ? 'good' : 'done', raise: hi ? 1 : 0 });
    });
    while (row.length < per) row.push({ top: '', tone: 'blank' });
    return row;
  });
  const tiles = result !== undefined ? [{ label: 'RESULT', value: showResult ? String(result) : '—', tone: showResult ? ('good' as const) : undefined }] : [];
  return (
    <AnimatedDiagram frames={frames} narration={narration[frames.frame]} tiles={tiles}>
      <IsoStrip items={items} perRow={per} height={Math.min(420, 160 + columns.length * 90)} label={label} />
      {showMarks && crossOut && <p className="fcol-reason">{crossOut.reason}</p>}
    </AnimatedDiagram>
  );
}

