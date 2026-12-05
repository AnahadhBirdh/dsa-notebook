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
import { transitionFor, useFrames, type Frames } from './animation/useFrames';
import { useNarration } from './diagramContext';
import { SvgDiagram } from './SvgDiagram';
import { wrapText } from './svgText';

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

/** Start delay of factor row j inside a column that is appearing (capped < 600 ms in total). */
const rowDelay = (j: number) => Math.min(j * 0.045, 0.3);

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

  return (
    <AnimatedDiagram frames={frames} narration={narration[frames.frame]}>
      <SvgDiagram width={W} height={H} label={label}>
        {columns.map((column, c) => {
          const cx = centerX(c);
          const shown = frames.frame >= c;
          const crossed = showMarks && crossOut && crossOut.column === c ? crossOut.factors : [];
          return (
            <g key={`${c}-${column.number}`} className={frames.frame === c ? 'flash-svg' : undefined}>
              <rect className="d-col" x={cx - COL_W / 2} y={TOP} width={COL_W} height={columnBottom - TOP + 10} rx={16} />
              <text className="d-col-num" x={cx} y={TOP + 44}>
                {column.number}
              </text>
              {column.label !== undefined && (
                <text className="d-col-label" x={cx} y={TOP + 72}>
                  {column.label}
                </text>
              )}
              {column.factors.map((factor, j) => (
                <Token
                  key={`${j}-${factor}`}
                  factor={factor}
                  cx={cx}
                  y={tokensTop + j * ROW}
                  shown={shown}
                  delay={rowDelay(j)}
                  highlighted={showMarks && factor === highlight}
                  crossed={crossed.includes(factor)}
                  frames={frames}
                />
              ))}
              {crossed.length > 0 &&
                reasonLines.map((line, k) => (
                  <motion.text
                    key={k}
                    className="d-reason"
                    x={cx}
                    y={reasonTop + k * REASON_LINE + 12}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={transitionFor(frames, { duration: 0.2, delay: 0.3 })}
                  >
                    {line}
                  </motion.text>
                ))}
            </g>
          );
        })}

        {showResult && <ResultBadge x={W / 2} y={resultTop} text={`gcd = ${result}`} frames={frames} />}
      </SvgDiagram>
    </AnimatedDiagram>
  );
}

interface TokenProps {
  factor: number;
  cx: number;
  y: number;
  shown: boolean;
  delay: number;
  highlighted: boolean;
  crossed: boolean;
  frames: Frames;
}

function Token({ factor, cx, y, shown, delay, highlighted, crossed, frames }: TokenProps) {
  return (
    <g>
      {highlighted && (
        <motion.rect
          className="d-hl"
          data-bubble-anchor=""
          x={cx - TOKEN_W / 2 - 10}
          y={y - 5}
          width={TOKEN_W + 20}
          height={TOKEN_H + 10}
          rx={6}
          initial={{ scaleX: 0, rotate: -2 }}
          animate={{ scaleX: 1, rotate: -2 }}
          style={{ originX: 0 }}
          transition={transitionFor(frames, { duration: 0.3 })}
        />
      )}
      <motion.g
        initial={false}
        animate={{ opacity: shown ? 1 : 0, y: shown ? 0 : -8 }}
        transition={transitionFor(frames, { duration: 0.2, delay: shown ? delay : 0 })}
        aria-hidden={!shown}
      >
        <rect
          className={`d-token${highlighted ? ' is-highlighted' : ''}${crossed ? ' is-crossed' : ''}`}
          x={cx - TOKEN_W / 2}
          y={y}
          width={TOKEN_W}
          height={TOKEN_H}
          rx={TOKEN_H / 2}
        />
        <text className={`d-token-text${highlighted ? ' is-highlighted' : ''}${crossed ? ' is-crossed' : ''}`} x={cx} y={y + TOKEN_H / 2}>
          {factor}
        </text>
      </motion.g>
      {crossed && (
        <motion.line
          className="d-strike"
          data-bubble-anchor=""
          x1={cx - TOKEN_W / 2 + 6}
          y1={y + TOKEN_H / 2 + 7}
          x2={cx + TOKEN_W / 2 - 6}
          y2={y + TOKEN_H / 2 - 7}
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={transitionFor(frames, { duration: 0.3 })}
        />
      )}
    </g>
  );
}

function ResultBadge({ x, y, text, frames }: { x: number; y: number; text: string; frames: Frames }) {
  const width = Math.max(140, text.length * 13 + 40);
  return (
    <motion.g
      className="flash-svg"
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={transitionFor(frames, { duration: 0.25 })}
    >
      <rect className="d-result" x={x - width / 2} y={y} width={width} height={RESULT_H} rx={RESULT_H / 2} />
      <text className="d-result-text" x={x} y={y + RESULT_H / 2}>
        {text}
      </text>
    </motion.g>
  );
}
