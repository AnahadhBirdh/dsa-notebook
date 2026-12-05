// `env-compare` (animated): two (or more) algorithms timed side by side while the conditions change,
// one row per frame, like the notes (docs/LESSON_FORMAT.md).
//   columns[] { name }, rows[] { cells[] { time, env?, change? }, say }
// Rows appear one per frame, joined by arrows that carry the `change` ("upgrading to Mac M5"). A time
// that changed from the row above pulses. A "faster" crown sits on the fastest lane of the newest
// row and travels to the other lane when the winner changes (both lanes get one on a tie).

import { LayoutGroup, motion } from 'motion/react';
import { useId, type CSSProperties } from 'react';
import type { EnvCompareDiagram as EnvCompareData } from '../../types/lesson';
import { MathText } from '../lesson/MathText';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { transitionFor, useFrames } from './animation/useFrames';
import { useNarration } from './diagramContext';

/** Seconds in "15 sec" (for comparing lanes); NaN when the text has no number. */
const seconds = (time: string) => parseFloat(time);

export function EnvCompareDiagram({ diagram }: { diagram: EnvCompareData }) {
  const { columns, rows } = diagram;
  const narration = useNarration(diagram);
  const frames = useFrames(rows.length, diagram.animation);
  const group = useId();
  const current = rows[frames.frame];
  const times = current ? current.cells.map((c) => seconds(c.time)) : [];
  const best = Math.min(...times.filter((t) => !Number.isNaN(t)));
  const winners = times.map((t, i) => (t === best ? i : -1)).filter((i) => i >= 0);

  return (
    <AnimatedDiagram frames={frames} narration={narration[frames.frame]}>
      <LayoutGroup id={group}>
        <div className="env" style={{ '--env-cols': columns.length } as CSSProperties}>
          {columns.map((col, c) => (
            <p key={c} className="env__name" style={{ gridColumn: c + 1, gridRow: 1 }}>
              {col.name}
            </p>
          ))}
          {rows.map((row, r) => {
            const visible = r <= frames.frame;
            return row.cells.map((cell, c) => {
              const above = rows[r - 1]?.cells[c];
              const changed = above !== undefined && above.time !== cell.time;
              const isWinner = r === frames.frame && winners.includes(c);
              return (
                <motion.div
                  key={`${r}-${c}`}
                  className="env__slot"
                  style={{ gridColumn: c + 1, gridRow: r + 2 }}
                  aria-hidden={!visible}
                  initial={false}
                  animate={{ opacity: visible ? 1 : 0, y: visible ? 0 : -6 }}
                  transition={transitionFor(frames, { duration: 0.3 })}
                >
                  {r > 0 && (
                    <div className="env__arrow">
                      <span aria-hidden="true">↓</span>
                      {cell.change && <span className="env__change">{cell.change}</span>}
                    </div>
                  )}
                  <div className={`env__cell${isWinner ? ' is-winner' : ''}`} {...(r === frames.frame && c === 0 ? { 'data-bubble-anchor': '' } : {})}>
                    <span key={changed && r === frames.frame ? `t-${frames.frame}` : 't'} className={`env__time${changed && r === frames.frame ? ' flash' : ''}`}>
                      <MathText text={cell.time} />
                    </span>
                    {cell.env && <span className="env__env">{cell.env}</span>}
                    {isWinner && (
                      <motion.span
                        layoutId={c === winners[0] ? `${group}-crown` : undefined}
                        className="env__crown"
                        transition={transitionFor(frames, { duration: 0.45 })}
                      >
                        <span aria-hidden="true">👑</span> faster
                      </motion.span>
                    )}
                  </div>
                </motion.div>
              );
            });
          })}
        </div>
      </LayoutGroup>
    </AnimatedDiagram>
  );
}
