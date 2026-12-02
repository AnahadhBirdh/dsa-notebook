// `agenda`: a vertical list of numbered cards (docs/LESSON_FORMAT.md).
//   items          the card texts, top to bottom
//   active?        index of the card to emphasize
//   highlightItem? index of the card to mark with the green highlighter
//   highlightLabel? small label shown on that card
//
// Layout math: the drawing is exactly as wide as the panel (1 SVG unit = 1 CSS pixel), so the
// text is shown at its real size on every screen. Each card's text is wrapped to the space
// left of the number circle (and of the label pill, if any); a card is as tall as its lines.

import { motion } from 'motion/react';
import { useLayoutEffect, useRef, useState } from 'react';
import type { AgendaDiagram as AgendaData } from '../../types/lesson';
import { SvgDiagram } from './SvgDiagram';
import { wrapText } from './svgText';
import { useElementWidth } from './useElementWidth';

const PAD = 4;
const GAP = 12;
const CARD_PAD_Y = 16;
const NUM_R = 16;
const NUM_CX = PAD + 34;
const TEXT_X = PAD + 64;
const PILL_FONT = 13;
/** Average character width as a share of the font size (used to wrap text). */
const CHAR_W = 0.55;

/** Start delay of card i: staggered, but capped so the whole animation stays under 600ms. */
const stagger = (i: number) => Math.min(i * 0.06, 0.24);

interface Metrics {
  width: number;
  font: number;
  lineH: number;
}

function metricsFor(panelWidth: number): Metrics {
  const width = Math.max(280, Math.round(panelWidth));
  const font = width < 480 ? 17 : 20;
  return { width, font, lineH: Math.round(font * 1.4) };
}

const pillWidth = (label: string) => label.length * PILL_FONT * 0.62 + 24;

interface CardLayout {
  item: string;
  i: number;
  lines: string[];
  y: number;
  height: number;
  hasPill: boolean;
}

/** Positions the cards top to bottom; each card is as tall as its (wrapped) text. */
function layoutCards({ items, highlightItem, highlightLabel }: AgendaData, m: Metrics) {
  const cards: CardLayout[] = [];
  let y = PAD;
  items.forEach((item, i) => {
    const hasPill = i === highlightItem && highlightLabel !== undefined;
    const reserved = hasPill ? pillWidth(highlightLabel ?? '') + 28 : 20;
    const maxChars = Math.max(8, Math.floor((m.width - TEXT_X - PAD - reserved) / (m.font * CHAR_W)));
    const lines = wrapText(item, maxChars);
    const height = CARD_PAD_Y * 2 + lines.length * m.lineH;
    cards.push({ item, i, lines, y, height, hasPill });
    y += height + GAP;
  });
  return { cards, height: y - GAP + PAD };
}

export function AgendaDiagram({ diagram }: { diagram: AgendaData }) {
  const [ref, panelWidth] = useElementWidth<HTMLDivElement>();

  return (
    <div ref={ref} className="diagram-fit">
      {panelWidth !== null && <AgendaSvg diagram={diagram} m={metricsFor(panelWidth)} />}
    </div>
  );
}

function AgendaSvg({ diagram, m }: { diagram: AgendaData; m: Metrics }) {
  const { items, active, highlightItem, highlightLabel } = diagram;
  const { cards, height: H } = layoutCards(diagram, m);
  const W = m.width;

  const label =
    'Numbered list: ' +
    items.map((item, i) => `${i + 1}. ${item}`).join('; ') +
    (active !== undefined ? `. Current: ${items[active]}` : '') +
    (highlightItem !== undefined
      ? `. Highlighted: ${items[highlightItem]}${highlightLabel ? ` (${highlightLabel})` : ''}`
      : '');

  return (
    <SvgDiagram width={W} height={H} label={label}>
      {cards.map(({ item, i, lines, y: top, height, hasPill }) => {
        const isActive = i === active;
        const isMarked = i === highlightItem;
        const firstBaseline = top + height / 2 - ((lines.length - 1) * m.lineH) / 2 + m.font * 0.35;
        const pillW = pillWidth(highlightLabel ?? '');

        return (
          <motion.g
            key={`${i}-${item}`}
            initial={{ opacity: 0, x: -14 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.22, delay: stagger(i) }}
          >
            <rect
              className={`d-card${isActive ? ' is-active' : ''}`}
              x={PAD}
              y={top}
              width={W - PAD * 2}
              height={height}
              rx={14}
            />
            <circle className={`d-num${isActive ? ' is-active' : ''}`} cx={NUM_CX} cy={top + height / 2} r={NUM_R} />
            <text className={`d-num-text${isActive ? ' is-active' : ''}`} x={NUM_CX} y={top + height / 2}>
              {i + 1}
            </text>

            {lines.map((line, k) => (
              <MarkedText
                key={k}
                text={line}
                x={TEXT_X}
                y={firstBaseline + k * m.lineH}
                fontSize={m.font}
                marked={isMarked}
                className={`d-text${isActive || isMarked ? ' is-strong' : ''}`}
                delay={stagger(i) + 0.1}
              />
            ))}

            {hasPill && (
              <g>
                <rect
                  className="d-pill"
                  x={W - PAD - 14 - pillW}
                  y={top + height / 2 - 14}
                  width={pillW}
                  height={28}
                  rx={14}
                />
                <text className="d-pill-text" x={W - PAD - 14 - pillW / 2} y={top + height / 2}>
                  {highlightLabel}
                </text>
              </g>
            )}
          </motion.g>
        );
      })}
    </SvgDiagram>
  );
}

interface MarkedTextProps {
  text: string;
  x: number;
  y: number;
  fontSize: number;
  marked: boolean;
  className: string;
  delay: number;
}

/** SVG text with an optional green highlighter stroke behind it, sized to the real text width. */
function MarkedText({ text, x, y, fontSize, marked, className, delay }: MarkedTextProps) {
  const ref = useRef<SVGTextElement>(null);
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);

  useLayoutEffect(() => {
    if (!marked || !ref.current) return;
    const b = ref.current.getBBox();
    setBox({ width: b.width, height: b.height });
  }, [marked, text, fontSize]);

  return (
    <>
      {marked && box && (
        <motion.rect
          className="d-hl"
          x={x - 6}
          y={y - box.height * 0.62}
          width={box.width + 12}
          height={box.height * 0.78}
          rx={4}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          style={{ originX: 0 }}
          transition={{ duration: 0.25, delay }}
        />
      )}
      <text ref={ref} className={className} x={x} y={y} style={{ fontSize }}>
        {text}
      </text>
    </>
  );
}
