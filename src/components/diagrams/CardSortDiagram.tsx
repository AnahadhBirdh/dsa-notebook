// `card-sort` (animated): steps of a task on cards, first jumbled, then in the right order
// (docs/LESSON_FORMAT.md).
//   title?, cards[] (jumbled order, as in the notes), order[] (correct order),
//   state: "jumbled" | "sorted", interactive? (only with jumbled)
//
// jumbled              cards in `cards` order (two columns on wide panels, one on phones).
// jumbled + interactive the reader taps cards in the order they think is right; each tapped card
//                      gets the next number. Check marks each position ✓ / ✗; Reset clears.
//                      The answer is never shown here (the next step does that).
// sorted               one frame per card: on frame k the k-th card of `order` travels into its
//                      numbered place (narration: "3rd step: Enter correct Pin." + its reason),
//                      then a last frame with all of them in order. Each card keeps one identity
//                      (layoutId), so motion animates it from its old place to its new one: it
//                      visibly moves, it does not just fade. The cards are drawn jumbled for one
//                      moment when the step opens, so even the first card is seen travelling.
//
// Text cards: drawn with HTML (wrapping text, real buttons), not SVG.

import { LayoutGroup, motion } from 'motion/react';
import { useEffect, useId, useState } from 'react';
import { cardSortInteractive } from '../../lib/narration';
import { NarrationBox } from '../guide/NarrationBox';
import type { CardSortDiagram as CardSortData } from '../../types/lesson';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { transitionFor, useFrames, type Frames } from './animation/useFrames';
import { useNarration } from './diagramContext';

export function CardSortDiagram({ diagram }: { diagram: CardSortData }) {
  if (diagram.state === 'sorted') return <SortedCards diagram={diagram} />;
  if (diagram.interactive) return <InteractiveCards diagram={diagram} />;
  return <JumbledCards diagram={diagram} />;
}

function Title({ title }: { title?: string }) {
  return title ? <p className="card-sort__title">{title}</p> : null;
}

// ---------- jumbled (static) ----------

function JumbledCards({ diagram }: { diagram: CardSortData }) {
  const frames = useFrames(1, diagram.animation);
  const narration = useNarration(diagram);
  return (
    <AnimatedDiagram frames={frames} narration={narration[0] || undefined}>
      <div className="card-sort">
        <Title title={diagram.title} />
        <ul className="card-sort__grid" aria-label="Cards, jumbled">
          {diagram.cards.map((card, i) => (
            <motion.li
              key={i}
              className="sort-card"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={transitionFor(frames, { duration: 0.25, delay: Math.min(i * 0.04, 0.3) })}
            >
              {card}
            </motion.li>
          ))}
        </ul>
      </div>
    </AnimatedDiagram>
  );
}

// ---------- jumbled + interactive ----------

function InteractiveCards({ diagram }: { diagram: CardSortData }) {
  const { cards, order } = diagram;
  // Card indexes in the order the reader tapped them.
  const [picks, setPicks] = useState<number[]>([]);
  const [checked, setChecked] = useState(false);

  const numberOf = (i: number) => {
    const at = picks.indexOf(i);
    return at === -1 ? null : at + 1;
  };
  const isRight = (i: number) => {
    const n = numberOf(i);
    return n !== null && order[n - 1] === cards[i];
  };
  const rightCount = cards.filter((_, i) => isRight(i)).length;
  const allNumbered = picks.length === cards.length;

  const tap = (i: number) => {
    if (checked || picks.includes(i)) return;
    setPicks([...picks, i]);
  };
  const reset = () => {
    setPicks([]);
    setChecked(false);
  };

  const status = checked
    ? `${rightCount} of ${cards.length} in the right place.`
    : allNumbered
      ? 'All cards numbered. Press Check.'
      : picks.length === 0
        ? 'Tap the cards in the order you think is right.'
        : `${picks.length} of ${cards.length} numbered.`;

  return (
    <div className="card-sort is-interactive">
      <Title title={diagram.title} />
      <ul className="card-sort__grid" aria-label="Cards: tap them in order">
        {cards.map((card, i) => {
          const n = numberOf(i);
          const right = checked && isRight(i);
          const wrong = checked && !isRight(i);
          return (
            <li key={i}>
              <button
                type="button"
                className={`sort-card sort-card--button${n !== null ? ' is-numbered' : ''}${right ? ' is-right' : ''}${wrong ? ' is-wrong' : ''}`}
                onClick={() => tap(i)}
                aria-disabled={checked || n !== null}
                aria-label={`${card}${n !== null ? `, number ${n}` : ''}${right ? ', right place' : ''}${wrong ? ', wrong place' : ''}`}
              >
                <span className="sort-card__num" aria-hidden="true">
                  {n ?? ''}
                </span>
                <span className="sort-card__text">{card}</span>
                {checked && (
                  <span className="sort-card__mark" aria-hidden="true">
                    {right ? '✓' : '✗'}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="card-sort__actions">
        <button type="button" className="nav-btn nav-btn--primary" onClick={() => setChecked(true)} disabled={!allNumbered || checked}>
          Check
        </button>
        <button type="button" className="nav-btn" onClick={reset} disabled={picks.length === 0}>
          Reset
        </button>
      </div>
      <p className="card-sort__status">{status}</p>
      <NarrationBox
        text={cardSortInteractive({
          picked: picks.map((i) => cards[i] ?? ''),
          checked,
          right: rightCount,
          total: cards.length,
        })}
        flashKey={`${picks.length}-${checked}`}
      />
    </div>
  );
}

// ---------- sorted (animated) ----------

/** For each position in `order`, the index of that card in `cards` (handles repeated texts). */
function orderToCardIndex(cards: string[], order: string[]): number[] {
  const used = new Set<number>();
  return order.map((text) => {
    const i = cards.findIndex((card, k) => card === text && !used.has(k));
    used.add(i);
    return i;
  });
}

function SortedCards({ diagram }: { diagram: CardSortData }) {
  const { cards, order } = diagram;
  const frames = useFrames(cards.length + 1, diagram.animation);
  const narration = useNarration(diagram);
  const group = useId();
  const cardAt = orderToCardIndex(cards, order);
  // One moment jumbled when the step opens, so the first card is seen travelling too.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(raf);
  }, []);
  const movedCount = ready ? Math.min(frames.frame + 1, cards.length) : 0;
  const moved = new Set(cardAt.slice(0, movedCount));

  return (
    <AnimatedDiagram frames={frames} narration={narration[frames.frame]}>
      <LayoutGroup id={group}>
        <div className="card-sort is-sorted">
          <Title title={diagram.title} />
          <div className="card-sort__areas">
            <div>
              <p className="card-sort__area-label">Jumbled</p>
              <ul className="card-sort__column">
                {cards.map((card, i) => (
                  <li key={i} className="card-slot">
                    {!moved.has(i) && <TravellingCard id={`${group}-${i}`} text={card} frames={frames} />}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="card-sort__area-label">In order</p>
              <ol className="card-sort__column">
                {order.map((text, k) => (
                  <li key={k} className="card-slot is-numbered" {...(k === movedCount - 1 ? { 'data-bubble-anchor': '' } : {})}>
                    <span className="card-slot__num" aria-hidden="true">
                      {k + 1}
                    </span>
                    {k < movedCount && (
                      <TravellingCard id={`${group}-${cardAt[k]}`} text={text} frames={frames} />
                    )}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </LayoutGroup>
    </AnimatedDiagram>
  );
}

function TravellingCard({ id, text, frames }: { id: string; text: string; frames: Frames }) {
  return (
    <motion.div
      layoutId={id}
      className="sort-card"
      transition={transitionFor(frames, { duration: 0.5, ease: [0.4, 0, 0.2, 1] })}
    >
      {text}
    </motion.div>
  );
}
