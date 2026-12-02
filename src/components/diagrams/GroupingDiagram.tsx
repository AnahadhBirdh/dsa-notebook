// `grouping` (animated): things start in one messy pile, then fly into their groups
// (docs/LESSON_FORMAT.md).
//   pileLabel?, groups[] { name, items[] }, columns? (default 2; 1 on phones),
//   startGrouped? (skip the pile), legend? [{ from, to }] (analogy key beside the grid)
//
// Frames:
//   - without startGrouped: frame 1 = every item scattered in the pile (slightly rotated,
//     overlapping); then one frame per group: that group's items fly into its box and the box
//     lights up. Then one frame per legend row.
//   - with startGrouped: frame 1 = items already in their boxes; then one frame per legend row.
//
// Each item keeps one identity (layoutId), so motion animates it from the pile to its box:
// it visibly flies there. Drawn with HTML (text chips, wrapping), like card-sort.
//
// Phones (diagram narrower than 640px): rooms in 2 compact columns. Once the pile is empty it
// collapses smoothly, so the rooms move up. When the animation starts, the diagram is scrolled
// into view if it is not fully on screen, so the flying items can be seen.

import { LayoutGroup, motion } from 'motion/react';
import { useEffect, useId, useRef, type CSSProperties } from 'react';
import type { GroupingDiagram as GroupingData } from '../../types/lesson';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { transitionFor, useFrames, type Frames } from './animation/useFrames';
import { useNarration } from './diagramContext';

/**
 * A fixed "random-looking" place in the pile for item k (same every time: no Math.random).
 * Chips in the pile are at most 42% wide (CSS) and start at most 54% from the left, so even the
 * longest chip stays inside the pile on a phone.
 */
function scatter(k: number, total: number) {
  const left = 3 + ((k * 37) % 48) + (total > 6 ? 0 : 3);
  const top = 8 + ((k * 29) % 46);
  const rotate = ((k * 7) % 11) - 5;
  return { left: `${left}%`, top: `${top}%`, rotate };
}

export function GroupingDiagram({ diagram }: { diagram: GroupingData }) {
  const { groups, legend = [], startGrouped = false, pileLabel, columns = 2 } = diagram;
  const groupFrames = startGrouped ? 0 : groups.length;
  const frames = useFrames(1 + groupFrames + legend.length, diagram.animation);
  const narration = useNarration(diagram);
  const layoutGroup = useId();

  // How many groups have received their items, which box is lit, how many legend rows show.
  const filled = startGrouped ? groups.length : Math.min(frames.frame, groups.length);
  const lit = !startGrouped && frames.frame >= 1 && frames.frame <= groups.length ? frames.frame - 1 : -1;
  const legendRows = Math.max(0, frames.frame - groupFrames);

  const pileEmpty = !startGrouped && filled === groups.length;

  // At the start of playback, make sure the whole diagram is on screen (below the sticky header).
  const rootRef = useRef<HTMLDivElement>(null);
  const startPlaying = frames.playing && frames.frame === 0;
  const instantScroll = frames.reducedMotion;
  useEffect(() => {
    if (!startPlaying) return;
    // Wait one frame: a smooth scroll requested in the same frame as the restart's layout
    // changes is dropped by the browser. Then measure and scroll only as far as needed.
    const frame = window.requestAnimationFrame(() => {
      // Measure the diagram panel: its top edge stays put while the pile grows back (inside
      // it, the diagram is centred and moves). Without a panel (dev gallery), the diagram.
      const element = rootRef.current?.closest('.diagram-panel') ?? rootRef.current;
      if (!element) return;
      const box = element.getBoundingClientRect();
      const top = (document.querySelector('.app-header')?.getBoundingClientRect().bottom ?? 0) + 8;
      const bottom = window.innerHeight - 8;
      let delta = 0;
      if (box.top < top) delta = box.top - top;
      else if (box.bottom > bottom) delta = Math.min(box.bottom - bottom, box.top - top);
      if (delta !== 0) window.scrollBy({ top: delta, behavior: instantScroll ? 'auto' : 'smooth' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [startPlaying, instantScroll]);

  const items = groups.flatMap((group, g) => group.items.map((text, k) => ({ text, g, id: `${layoutGroup}-${g}-${k}` })));
  const inPile = items.filter((item) => item.g >= filled);

  return (
    <AnimatedDiagram frames={frames} narration={narration[frames.frame]}>
      <LayoutGroup id={layoutGroup}>
        <div className="grouping" ref={rootRef}>
          {!startGrouped && (
            // Collapses smoothly once empty (after the last items have landed).
            <motion.div
              className="grouping__pile-wrap"
              initial={false}
              animate={pileEmpty ? { height: 0, opacity: 0, marginBottom: 0 } : { height: 'auto', opacity: 1, marginBottom: 16 }}
              transition={transitionFor(frames, { duration: 0.4, delay: pileEmpty ? 0.5 : 0, ease: 'easeInOut' })}
              style={{ overflow: pileEmpty ? 'hidden' : 'visible' }}
              aria-hidden={pileEmpty}
            >
            <div className="grouping__pile" aria-label={pileLabel ?? 'Pile'}>
              {pileLabel && <p className="grouping__pile-label">{pileLabel}</p>}
              {inPile.map((item) => {
                const index = items.indexOf(item);
                const place = scatter(index, items.length);
                return (
                  <Chip
                    key={item.id}
                    id={item.id}
                    text={item.text}
                    frames={frames}
                    rotate={place.rotate}
                    style={{ position: 'absolute', left: place.left, top: place.top }}
                  />
                );
              })}
            </div>
            </motion.div>
          )}

          <div className="grouping__body">
            <div className="grouping__grid" style={{ '--cols': columns, '--cols-phone': Math.min(columns, 2) } as CSSProperties}>
              {groups.map((group, g) => (
                <section key={g} className={`grouping__box${g === lit ? ' is-lit' : ''}`} aria-label={group.name}>
                  <p className="grouping__name">{group.name}</p>
                  <div className="grouping__items">
                    {g < filled && group.items.map((text, k) => (
                      <Chip key={k} id={`${layoutGroup}-${g}-${k}`} text={text} frames={frames} rotate={0} />
                    ))}
                  </div>
                  {g === lit && <span className="sr-only"> (items just arrived)</span>}
                </section>
              ))}
            </div>

            {legend.length > 0 && (
              <dl className="grouping__legend">
                {legend.map((row, r) => {
                  const shown = r < legendRows;
                  return (
                    <motion.div
                      key={r}
                      className="grouping__legend-row"
                      aria-hidden={!shown}
                      initial={false}
                      animate={{ opacity: shown ? 1 : 0, x: shown ? 0 : -8 }}
                      transition={transitionFor(frames, { duration: 0.3 })}
                    >
                      <dt>{row.from}</dt>
                      <span className="grouping__legend-arrow" aria-hidden="true">
                        →
                      </span>
                      <dd>{row.to}</dd>
                    </motion.div>
                  );
                })}
              </dl>
            )}
          </div>
        </div>
      </LayoutGroup>
    </AnimatedDiagram>
  );
}

interface ChipProps {
  id: string;
  text: string;
  frames: Frames;
  rotate: number;
  style?: CSSProperties;
}

function Chip({ id, text, frames, rotate, style }: ChipProps) {
  return (
    <motion.span
      layoutId={id}
      className="grouping__chip"
      style={style}
      initial={false}
      animate={{ rotate }}
      transition={transitionFor(frames, { duration: 0.5, ease: [0.4, 0, 0.2, 1] })}
    >
      {text}
    </motion.span>
  );
}
