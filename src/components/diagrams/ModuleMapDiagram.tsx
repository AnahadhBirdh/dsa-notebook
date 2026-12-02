// `module-map`: the course roadmap. One card per group, numbered items (docs/LESSON_FORMAT.md).
//   groups[]  { name, items[] }
//
// Layout math: every card is CARD_W wide. Each item is wrapped to lines (wrapText) and takes
// lines × LINE_H + ITEM_GAP of height; a card is HEADER_H + the sum of its items. On a wide
// panel the cards sit side by side (drawing height = tallest card); on a narrow panel (phone)
// they are stacked, so the text keeps a readable size instead of being scaled down.

import { motion } from 'motion/react';
import type { ModuleMapDiagram as ModuleMapData } from '../../types/lesson';
import { SvgDiagram } from './SvgDiagram';
import { wrapText } from './svgText';
import { useElementWidth } from './useElementWidth';

const CARD_W = 340;
const GAP = 24;
const PAD = 12;
const HEADER_H = 64;
const LINE_H = 24;
const ITEM_GAP = 12;
const NUM_X = 44; // right edge of the item numbers, from the card's left
const TEXT_X = 56;
const MAX_CHARS = 28;
/** Below this panel width (CSS px), cards are stacked. */
const STACK_BELOW = 600;

interface PlacedItem {
  number: number;
  lines: string[];
  y: number;
}

interface PlacedCard {
  name: string;
  x: number;
  y: number;
  height: number;
  items: PlacedItem[];
}

function layout(groups: ModuleMapData['groups'], stacked: boolean) {
  const cards: PlacedCard[] = [];
  let nextY = PAD;
  groups.forEach((group, g) => {
    let y = HEADER_H;
    const items = group.items.map((item, i) => {
      const lines = wrapText(item, MAX_CHARS);
      const placed = { number: i + 1, lines, y };
      y += lines.length * LINE_H + ITEM_GAP;
      return placed;
    });
    const height = y + 8;
    const x = stacked ? PAD : PAD + g * (CARD_W + GAP);
    cards.push({ name: group.name, x, y: stacked ? nextY : PAD, height, items });
    nextY += height + GAP;
  });
  const width = stacked ? CARD_W + PAD * 2 : PAD * 2 + groups.length * CARD_W + (groups.length - 1) * GAP;
  const height = stacked ? nextY - GAP + PAD : Math.max(...cards.map((c) => c.height)) + PAD * 2;
  return { cards, width, height };
}

export function ModuleMapDiagram({ diagram }: { diagram: ModuleMapData }) {
  const [ref, panelWidth] = useElementWidth<HTMLDivElement>();
  const stacked = diagram.groups.length > 1 && panelWidth !== null && panelWidth < STACK_BELOW;
  const { cards, width, height } = layout(diagram.groups, stacked);

  const label =
    'Course map: ' +
    diagram.groups
      .map((g) => `${g.name}: ${g.items.map((item, i) => `${i + 1}. ${item}`).join(', ')}`)
      .join('. ');

  return (
    <div ref={ref} className="diagram-fit is-tall">
      {panelWidth !== null && (
        <SvgDiagram width={width} height={height} label={label}>
          {cards.map((card, c) => (
            <motion.g
              key={card.name}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: c * 0.1 }}
            >
              <rect className="d-card" x={card.x} y={card.y} width={CARD_W} height={card.height} rx={16} />
              <GroupName x={card.x + 22} y={card.y + 40} name={card.name} />
              {card.items.map((item, i) => (
                <motion.g
                  key={i}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.2, delay: Math.min(0.1 + i * 0.025, 0.35) }}
                >
                  <text className="mm-num" x={card.x + NUM_X} y={card.y + item.y + 17}>
                    {item.number}.
                  </text>
                  {item.lines.map((line, k) => (
                    <text key={k} className="mm-item" x={card.x + TEXT_X} y={card.y + item.y + 17 + k * LINE_H}>
                      {line}
                    </text>
                  ))}
                </motion.g>
              ))}
            </motion.g>
          ))}
        </SvgDiagram>
      )}
    </div>
  );
}

/** Group name with the green highlighter behind it (width estimated from the text length). */
function GroupName({ x, y, name }: { x: number; y: number; name: string }) {
  const width = name.length * 12.5 + 14;
  return (
    <g>
      <rect className="d-hl" x={x - 6} y={y - 19} width={width} height={24} rx={4} />
      <text className="mm-name" x={x} y={y}>
        {name}
      </text>
    </g>
  );
}
