// `number-line`: a horizontal line with labeled points, left to right in array order
// (docs/LESSON_FORMAT.md).
//   items[]          { label, kind?: prime | marker | gap, highlighted? }
//   highlightRange?  [from, to] → blue band behind those items
//   pairs?, pairLabel?  brackets under pairs of items, each with the same label
//   arrow?           { from, to, label } → curved arrow above the line
//   verdict?         red stamp (e.g. "Contradiction")
//
// Layout math (all in SVG units; the whole drawing then scales to the panel width):
//   - The line is cut into equal slots of width S. Item i sits in the middle of slot i:
//         x(i) = PAD_X + S * i + S / 2
//   - The drawing is always at least MIN_SLOTS slots wide, and always H tall. So on every
//     number-line step of a lesson the coordinate system is the same, and an item at the
//     same index sits at exactly the same spot: nothing "jumps" between steps.
//   - Items are keyed by their label, so when the list changes (e.g. "Ph" is inserted before
//     "X"), motion slides the items that moved and fades in the new ones.
//   - Vertical bands: arrow above the line, items on the line (LINE_Y), pair brackets below,
//     verdict stamp in the bottom-right corner.
//   - bracket: a big "[" or "(" before item `from` and "]" or ")" after item `to`. A square bracket
//     includes that end; a round one leaves it out: that item is drawn faded (outside the band).
//   - script (animated): frame k shows everything listed in script entries 1..k ("item:i", "band",
//     "pair:i", "arrow", "verdict", "highlight:i"), with entry k's `say` as narration. Without a
//     script the number line is static and shows everything.
//   - Phones: the drawing is scaled down to fit, which would make labels tiny. So the text
//     size is multiplied by k = (wanted on-screen size) / (size after scaling), between 1 and
//     1.35, through the CSS variable --nl-k. Positions never change, only the text grows.

import { AnimatePresence, motion } from 'motion/react';
import type { CSSProperties, ReactNode } from 'react';
import type { NumberLineDiagram as NumberLineData, NumberLineItem } from '../../types/lesson';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { useFrames } from './animation/useFrames';
import { useDiagramContext, useNarration } from './diagramContext';
import { SvgDiagram } from './SvgDiagram';
import { useElementWidth } from './useElementWidth';

const S = 72;
const PAD_X = 16;
const MIN_SLOTS = 8;
const H = 300;
const LINE_Y = 150;
const R = 28; // radius of a prime token
const ARROW_GAP = R + 8; // arrow starts / ends this far above the line
const BRACKET_Y = LINE_Y + 46;

const xAt = (i: number) => PAD_X + S * i + S / 2;
const MOVE = { duration: 0.35, ease: 'easeInOut' } as const;
/** Labels should appear at least this big on screen (CSS px). Base label size is 22 units. */
const MIN_LABEL_PX = 14;
const MAX_TEXT_BOOST = 1.35;

/** Stable keys: the label, plus a counter if the same label appears more than once. */
function itemKeys(items: NumberLineItem[]): string[] {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const count = seen.get(item.label) ?? 0;
    seen.set(item.label, count + 1);
    return count === 0 ? item.label : `${item.label}#${count}`;
  });
}

function describe(d: NumberLineData): string {
  const name = (i: number) => d.items[i]?.label ?? '?';
  const parts = [
    'Number line: ' +
      d.items
        .map((it) => `${it.label}${it.kind && it.kind !== 'gap' ? ` (${it.kind})` : ''}${it.highlighted ? ' highlighted' : ''}`)
        .join(', '),
  ];
  if (d.highlightRange) parts.push(`band from ${name(d.highlightRange[0])} to ${name(d.highlightRange[1])}`);
  d.pairs?.forEach(([a, b]) => parts.push(`pair ${name(a)} and ${name(b)}${d.pairLabel ? `: ${d.pairLabel}` : ''}`));
  if (d.arrow) parts.push(`arrow from ${name(d.arrow.from)} to ${name(d.arrow.to)}: ${d.arrow.label}`);
  if (d.verdict) parts.push(`stamp: ${d.verdict}`);
  return parts.join('. ');
}

export function NumberLineDiagram({ diagram }: { diagram: NumberLineData }) {
  return diagram.script ? <ScriptedNumberLine diagram={diagram} /> : <NumberLineDrawing diagram={diagram} shown={null} />;
}

/** With a script: one frame per entry, cumulative. */
function ScriptedNumberLine({ diagram }: { diagram: NumberLineData }) {
  const narration = useNarration(diagram);
  // The component is kept across consecutive number-line steps (items do not jump), so each
  // new step's script must start over: resetKey = the step id.
  const stepId = useDiagramContext()?.step.id;
  const frames = useFrames(narration.length, diagram.animation, { resetKey: stepId });
  const shown = new Set((diagram.script ?? []).slice(0, frames.frame + 1).flatMap((e) => e.show));
  // what this frame adds: the bubble points at it
  const now = new Set(diagram.script?.[frames.frame]?.show ?? []);
  return (
    <AnimatedDiagram frames={frames} narration={narration[frames.frame]}>
      <NumberLineDrawing diagram={diagram} shown={shown} now={now} />
    </AnimatedDiagram>
  );
}

/** `shown` = the script keys revealed so far (null = no script: show everything). */
function NumberLineDrawing({ diagram, shown, now = new Set<string>() }: { diagram: NumberLineData; shown: Set<string> | null; now?: Set<string> }): ReactNode {
  const { items, pairLabel } = diagram;
  const has = (key: string) => shown === null || shown.has(key);
  const highlightRange = has('band') ? diagram.highlightRange : undefined;
  const pairs = diagram.pairs?.filter((_, i) => has(`pair:${i}`));
  const arrow = has('arrow') ? diagram.arrow : undefined;
  const verdict = has('verdict') ? diagram.verdict : undefined;
  const bracket = has('bracket') ? diagram.bracket : undefined;
  /** An item at an excluded ("(" / ")") end of the bracket: drawn faded. */
  const excluded = (i: number) =>
    bracket !== undefined && ((i === bracket.from && bracket.left === '(') || (i === bracket.to && bracket.right === ')'));
  const scripted = (diagram.script ?? []).flatMap((e) => e.show);
  /** An item's ring: from the start, unless the script switches it on with "highlight:i". */
  const ringed = (i: number) => items[i]?.highlighted === true && (!scripted.includes(`highlight:${i}`) || has(`highlight:${i}`));
  const W = PAD_X * 2 + Math.max(MIN_SLOTS, items.length) * S;
  const keys = itemKeys(items);
  const [ref, panelWidth] = useElementWidth<HTMLDivElement>();
  const scale = panelWidth ? Math.min(1, panelWidth / W) : 1;
  const k = Math.min(MAX_TEXT_BOOST, Math.max(1, MIN_LABEL_PX / 22 / scale));

  return (
    <div ref={ref} className="diagram-fit" style={{ '--nl-k': k } as CSSProperties}>
      <SvgDiagram width={W} height={H} label={describe(diagram)}>
        {/* Blue band behind the "known" items. Kept mounted so it resizes smoothly. */}
        <AnimatePresence>
          {highlightRange && (
            <motion.g
              key="band"
              initial={{ opacity: 0, x: xAt(highlightRange[0]) - S / 2 + 4 }}
              animate={{ opacity: 1, x: xAt(highlightRange[0]) - S / 2 + 4 }}
              exit={{ opacity: 0 }}
              transition={MOVE}
            >
              <motion.rect
                className="nl-band"
                x={0}
                y={LINE_Y - 42}
                height={84}
                rx={22}
                initial={{ width: (highlightRange[1] - highlightRange[0] + 1) * S - 8 }}
                animate={{ width: (highlightRange[1] - highlightRange[0] + 1) * S - 8 }}
                transition={MOVE}
              />
            </motion.g>
          )}
        </AnimatePresence>

        {/* The bracket: [ or ( before `from`, ] or ) after `to` */}
        <AnimatePresence>
          {bracket && (
            <motion.g key="bracket" className="nl-bracket-glyphs" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={MOVE}>
              <BracketGlyph x={xAt(bracket.from) - S / 2 + 2} side="left" round={bracket.left === '('} />
              <BracketGlyph x={xAt(bracket.to) + S / 2 - 2} side="right" round={bracket.right === ')'} />
            </motion.g>
          )}
        </AnimatePresence>

        {/* The line itself */}
        <line className="nl-axis" x1={PAD_X} y1={LINE_Y} x2={W - PAD_X} y2={LINE_Y} />

        {/* Pair brackets under the line */}
        <AnimatePresence>
          {pairs?.map(([a, b]) => {
            const x1 = xAt(Math.min(a, b));
            const x2 = xAt(Math.max(a, b));
            return (
              <motion.g
                key={`pair-${keys[a]}-${keys[b]}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25, delay: 0.2 }}
              >
                <path className="nl-bracket" d={`M ${x1} ${BRACKET_Y - 12} V ${BRACKET_Y} H ${x2} V ${BRACKET_Y - 12}`} />
                {pairLabel && (
                  <text className="nl-pair-label" x={(x1 + x2) / 2} y={BRACKET_Y + 28}>
                    {pairLabel}
                  </text>
                )}
              </motion.g>
            );
          })}
        </AnimatePresence>

        {/* Items: keyed by label, so items that stay keep their place and moved ones slide. */}
        <AnimatePresence>
          {items.map((item, i) => has(`item:${i}`) && (
            <motion.g
              key={keys[i]}
              {...(now.has(`item:${i}`) || now.has(`highlight:${i}`) ? { 'data-bubble-anchor': '' } : {})}
              initial={{ opacity: 0, x: xAt(i), y: -12 }}
              animate={{ opacity: 1, x: xAt(i), y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
              transition={{
                // Items that stay but change slot start sliding at once...
                x: MOVE,
                // ...new items fade in a bit later, once the items they push aside have
                // made room (so e.g. "Ph" never appears on top of "X"). Total stays < 600ms.
                opacity: { duration: 0.25, delay: 0.2 + Math.min(i * 0.025, 0.12) },
                y: { duration: 0.25, delay: 0.2 + Math.min(i * 0.025, 0.12) },
              }}
            >
              <g opacity={excluded(i) ? 0.4 : 1}>
                <Item item={{ ...item, highlighted: ringed(i) }} />
              </g>
            </motion.g>
          ))}
        </AnimatePresence>

        {/* Curved arrow above the line */}
        <AnimatePresence>
          {arrow && <Arrow key={`arrow-${keys[arrow.from]}-${keys[arrow.to]}`} from={arrow.from} to={arrow.to} label={arrow.label} />}
        </AnimatePresence>

        {/* Verdict stamp */}
        <AnimatePresence>
          {verdict && <Stamp key={`verdict-${verdict}`} text={verdict} canvasWidth={W} textScale={k} />}
        </AnimatePresence>
      </SvgDiagram>
    </div>
  );
}

/** One item, drawn around (0, LINE_Y); the parent <g> moves it to its slot. */
/** A tall "[" / "]" (square: end included) or "(" / ")" (round: end left out). */
function BracketGlyph({ x, side, round }: { x: number; side: 'left' | 'right'; round: boolean }) {
  const top = LINE_Y - 48;
  const bottom = LINE_Y + 48;
  const out = side === 'left' ? 1 : -1; // direction of the serifs / bulge (towards the items)
  const d = round
    ? `M ${x + out * 10} ${top} Q ${x - out * 10} ${LINE_Y} ${x + out * 10} ${bottom}`
    : `M ${x + out * 12} ${top} H ${x} V ${bottom} H ${x + out * 12}`;
  return <path className={`nl-bracket-glyph${round ? ' is-round' : ''}`} d={d} />;
}

function Item({ item }: { item: NumberLineItem }) {
  const marked = item.highlighted === true;
  return (
    <g>
      <AnimatePresence>
        {marked && (
          <motion.ellipse
            key="hl"
            className="d-hl"
            cx={0}
            cy={LINE_Y}
            rx={R + 12}
            ry={R + 7}
            initial={{ scale: 0, rotate: -10 }}
            animate={{ scale: 1, rotate: -10 }}
            exit={{ scale: 0 }}
            transition={{ duration: 0.25, delay: 0.25 }}
          />
        )}
      </AnimatePresence>

      {item.kind === 'prime' && (
        <circle className={`nl-prime${marked ? ' is-highlighted' : ''}`} cx={0} cy={LINE_Y} r={R} />
      )}
      {item.kind === undefined && (
        <rect className={`nl-plain${marked ? ' is-highlighted' : ''}`} x={-28} y={LINE_Y - 22} width={56} height={44} rx={12} />
      )}
      {(item.kind === 'marker' || item.kind === 'gap') && (
        // Paper-colored backing so the line does not run through the label.
        <rect className="nl-backing" x={-22} y={LINE_Y - 18} width={44} height={36} rx={8} />
      )}

      <text
        className={`nl-label nl-label--${item.kind ?? 'plain'}${marked ? ' is-highlighted' : ''}`}
        x={0}
        y={LINE_Y}
      >
        {item.label}
      </text>
    </g>
  );
}

function Arrow({ from, to, label }: { from: number; to: number; label: string }) {
  const x1 = xAt(from);
  const x2 = xAt(to);
  const y = LINE_Y - ARROW_GAP;
  const lift = 50 + Math.abs(x2 - x1) * 0.15; // wider arrows arch higher
  const cx = (x1 + x2) / 2;
  const cy = y - lift; // control point of the quadratic curve
  const peakY = y - lift / 2; // the curve's highest point is halfway to the control point

  // Arrowhead: a small triangle pointing along the curve's direction at its end (from C to P2).
  const angle = Math.atan2(y - cy, x2 - cx);
  const head = (a: number) => `${x2 - 12 * Math.cos(angle + a)},${y - 12 * Math.sin(angle + a)}`;

  return (
    <motion.g initial={{ opacity: 1 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.path
        className="nl-arrow"
        d={`M ${x1} ${y} Q ${cx} ${cy} ${x2} ${y}`}
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.35, delay: 0.15 }}
      />
      <motion.polygon
        className="nl-arrowhead"
        points={`${x2},${y} ${head(0.45)} ${head(-0.45)}`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.1, delay: 0.45 }}
      />
      <motion.text
        className="nl-arrow-label"
        x={cx}
        y={peakY - 12}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2, delay: 0.3 }}
      >
        {label}
      </motion.text>
    </motion.g>
  );
}

function Stamp({ text, canvasWidth, textScale }: { text: string; canvasWidth: number; textScale: number }) {
  const width = text.length * 14 * textScale + 44;
  const cx = canvasWidth - PAD_X - width / 2 - 6;
  const cy = H - 46;
  return (
    <motion.g
      initial={{ opacity: 0, scale: 1.4, rotate: -8 }}
      animate={{ opacity: 1, scale: 1, rotate: -8 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, delay: 0.35 }}
    >
      <rect className="nl-stamp" x={cx - width / 2} y={cy - 24} width={width} height={48} rx={8} />
      <rect className="nl-stamp-inner" x={cx - width / 2 + 5} y={cy - 19} width={width - 10} height={38} rx={5} />
      <text className="nl-stamp-text" x={cx} y={cy}>
        {text}
      </text>
    </motion.g>
  );
}
