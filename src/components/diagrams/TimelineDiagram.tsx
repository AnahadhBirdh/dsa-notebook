// `timeline`: no props. Draws the step's `notes` lines, in order and exactly as written, as a
// simple vertical timeline: a dot per line, joined by a vertical rule (docs/LESSON_FORMAT.md).
//
// Layout math: each line is wrapped (wrapText) and takes lines × LINE_H + GAP of height; the
// dot sits next to its entry's first line; the rule runs from the first dot to the last.

import { motion } from 'motion/react';
import { SvgDiagram } from './SvgDiagram';
import { wrapText } from './svgText';

const W = 520;
const PAD = 24;
const DOT_X = 44;
const TEXT_X = 76;
const LINE_H = 28;
const GAP = 22;
const MAX_CHARS = 30;

interface Entry {
  wrapped: string[];
  /** Baseline of the entry's first line. */
  y: number;
}

function layoutEntries(lines: string[]): { entries: Entry[]; height: number } {
  const entries: Entry[] = [];
  let y = PAD + 20;
  for (const line of lines) {
    const wrapped = wrapText(line, MAX_CHARS);
    entries.push({ wrapped, y });
    y += wrapped.length * LINE_H + GAP;
  }
  return { entries, height: y - GAP + PAD - 6 };
}

export function TimelineDiagram({ lines }: { lines: string[] }) {
  const { entries, height: H } = layoutEntries(lines);
  const firstY = entries[0]?.y ?? PAD;
  const lastY = entries[entries.length - 1]?.y ?? PAD;

  return (
    <SvgDiagram width={W} height={H} label={'Timeline: ' + lines.join('; ')}>
      <motion.line
        className="tl-rule"
        x1={DOT_X}
        y1={firstY - 6}
        x2={DOT_X}
        y2={lastY - 6}
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.4 }}
      />
      {entries.map((entry, i) => (
        <motion.g
          key={i}
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.22, delay: Math.min(i * 0.07, 0.35) }}
        >
          <circle className="tl-dot" cx={DOT_X} cy={entry.y - 6} r={9} />
          {entry.wrapped.map((part, k) => (
            <text key={k} className="tl-text" x={TEXT_X} y={entry.y + k * LINE_H}>
              {part}
            </text>
          ))}
        </motion.g>
      ))}
    </SvgDiagram>
  );
}
