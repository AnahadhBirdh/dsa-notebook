// `timeline`: no props. Draws the step's `notes` lines, in order and exactly as written, as a
// simple vertical timeline: a dot per line, joined by a vertical rule (docs/LESSON_FORMAT.md).
//
// Layout math: the drawing is exactly as wide as the panel (1 SVG unit = 1 CSS pixel), so the
// text keeps its real size on phones. Each line is wrapped to the width left of the dots and
// takes lines × lineH + GAP of height; the dot sits next to the entry's first line; the rule
// runs from the first dot to the last.

import { motion } from 'motion/react';
import { SvgDiagram } from './SvgDiagram';
import { wrapText } from './svgText';
import { useElementWidth } from './useElementWidth';

const PAD = 16;
const DOT_X = 28;
const TEXT_X = 56;
const GAP = 18;
const CHAR_W = 0.55;

interface Entry {
  wrapped: string[];
  /** Baseline of the entry's first line. */
  y: number;
}

function layoutEntries(lines: string[], width: number, font: number, lineH: number) {
  const maxChars = Math.max(8, Math.floor((width - TEXT_X - PAD) / (font * CHAR_W)));
  const entries: Entry[] = [];
  let y = PAD + font;
  for (const line of lines) {
    const wrapped = wrapText(line, maxChars);
    entries.push({ wrapped, y });
    y += wrapped.length * lineH + GAP;
  }
  return { entries, height: y - GAP - lineH + font * 0.4 + PAD };
}

export function TimelineDiagram({ lines }: { lines: string[] }) {
  const [ref, panelWidth] = useElementWidth<HTMLDivElement>();
  return (
    <div ref={ref} className="diagram-fit">
      {panelWidth !== null && <TimelineSvg lines={lines} panelWidth={panelWidth} />}
    </div>
  );
}

function TimelineSvg({ lines, panelWidth }: { lines: string[]; panelWidth: number }) {
  const W = Math.max(280, Math.round(panelWidth));
  const font = W < 480 ? 17 : W >= 700 ? 33 : 21; // UI v2.4: large type in the wide scene card
  const lineH = Math.round(font * 1.35);
  const { entries, height: H } = layoutEntries(lines, W, font, lineH);
  const dotY = (y: number) => y - font * 0.35;
  const firstY = dotY(entries[0]?.y ?? PAD);
  const lastY = dotY(entries[entries.length - 1]?.y ?? PAD);

  return (
    <SvgDiagram width={W} height={H} label={'Timeline: ' + lines.join('; ')}>
      <motion.line
        className="tl-rule"
        x1={DOT_X}
        y1={firstY}
        x2={DOT_X}
        y2={lastY}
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
          <circle className="tl-dot" cx={DOT_X} cy={dotY(entry.y)} r={8} />
          {entry.wrapped.map((part, k) => (
            <text key={k} className="tl-text" x={TEXT_X} y={entry.y + k * lineH} style={{ fontSize: font }}>
              {part}
            </text>
          ))}
        </motion.g>
      ))}
    </SvgDiagram>
  );
}
