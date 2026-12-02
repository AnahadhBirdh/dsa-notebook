// `agenda`: a vertical list of numbered cards (docs/LESSON_FORMAT.md).
//   items          the card texts, top to bottom
//   active?        index of the card to emphasize
//   highlightItem? index of the card to mark with the green highlighter
//   highlightLabel? small label shown on that card

import { motion } from 'motion/react';
import { useLayoutEffect, useRef, useState } from 'react';
import type { AgendaDiagram as AgendaData } from '../../types/lesson';
import { SvgDiagram } from './SvgDiagram';
import { wrapText } from './svgText';

const W = 640;
const PAD = 16;
const GAP = 14;
const LINE_H = 28;
const CARD_PAD_Y = 18;
const TEXT_X = PAD + 72;
const NUM_CX = PAD + 38;
const PILL_FONT = 14;

/** Start delay of card i: staggered, but capped so the whole animation stays under 600ms. */
const stagger = (i: number) => Math.min(i * 0.06, 0.24);

interface CardLayout {
  item: string;
  i: number;
  lines: string[];
  y: number;
  height: number;
  hasPill: boolean;
}

/** Positions the cards top to bottom; each card is as tall as its (wrapped) text. */
function layoutCards({ items, highlightItem, highlightLabel }: AgendaData): {
  cards: CardLayout[];
  height: number;
} {
  const cards: CardLayout[] = [];
  let y = PAD;
  items.forEach((item, i) => {
    const hasPill = i === highlightItem && highlightLabel !== undefined;
    const lines = wrapText(item, hasPill ? 30 : 40);
    const height = CARD_PAD_Y * 2 + lines.length * LINE_H;
    cards.push({ item, i, lines, y, height, hasPill });
    y += height + GAP;
  });
  return { cards, height: y - GAP + PAD };
}

export function AgendaDiagram({ diagram }: { diagram: AgendaData }) {
  const { items, active, highlightItem, highlightLabel } = diagram;

  const { cards, height: H } = layoutCards(diagram);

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
        const firstBaseline = top + height / 2 - ((lines.length - 1) * LINE_H) / 2 + 7;
        const pillW = (highlightLabel?.length ?? 0) * PILL_FONT * 0.6 + 26;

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
            <circle className={`d-num${isActive ? ' is-active' : ''}`} cx={NUM_CX} cy={top + height / 2} r={17} />
            <text
              className={`d-num-text${isActive ? ' is-active' : ''}`}
              x={NUM_CX}
              y={top + height / 2}
            >
              {i + 1}
            </text>

            {lines.map((line, k) => (
              <MarkedText
                key={k}
                text={line}
                x={TEXT_X}
                y={firstBaseline + k * LINE_H}
                marked={isMarked}
                className={`d-text${isActive || isMarked ? ' is-strong' : ''}`}
                delay={stagger(i) + 0.1}
              />
            ))}

            {hasPill && (
              <g>
                <rect
                  className="d-pill"
                  x={W - PAD - 16 - pillW}
                  y={top + height / 2 - 15}
                  width={pillW}
                  height={30}
                  rx={15}
                />
                <text className="d-pill-text" x={W - PAD - 16 - pillW / 2} y={top + height / 2}>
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
  marked: boolean;
  className: string;
  delay: number;
}

/** SVG text with an optional green highlighter stroke behind it, sized to the real text width. */
function MarkedText({ text, x, y, marked, className, delay }: MarkedTextProps) {
  const ref = useRef<SVGTextElement>(null);
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);

  useLayoutEffect(() => {
    if (!marked || !ref.current) return;
    const b = ref.current.getBBox();
    setBox({ width: b.width, height: b.height });
  }, [marked, text]);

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
      <text ref={ref} className={className} x={x} y={y}>
        {text}
      </text>
    </>
  );
}
