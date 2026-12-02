// `derivation` (animated): lines of reasoning that appear one at a time, each joined to the
// next by a small ↓ (docs/LESSON_FORMAT.md).
//   lines[]  { text, highlight?: green | orange | red | blue, note? }
// Frames: one per line. Frame k shows lines 1…k.
//
// Every line is laid out from the start (future lines are invisible), so the diagram keeps
// the same height while it plays and nothing below it jumps. A highlighted line gets a
// highlighter-pen stroke that sweeps in from the left when the line appears.
//
// Text-first diagram: drawn with HTML (real text wrapping, superscripts), not SVG.

import { motion } from 'motion/react';
import type { DerivationDiagram as DerivationData } from '../../types/lesson';
import { MathText } from '../lesson/MathText';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { transitionFor, useFrames } from './animation/useFrames';
import { useNarration } from './diagramContext';

const HIGHLIGHT_NAMES = {
  green: 'green (result)',
  orange: 'orange',
  red: 'red',
  blue: 'blue',
} as const;

export function DerivationDiagram({ diagram }: { diagram: DerivationData }) {
  const frames = useFrames(diagram.lines.length, diagram.animation);
  const narration = useNarration(diagram);

  return (
    <AnimatedDiagram frames={frames} narration={narration[frames.frame]}>
      <ol className="derivation">
        {diagram.lines.map((line, i) => {
          const visible = i <= frames.frame;
          return (
            <motion.li
              key={i}
              className={`derivation__step${visible ? ' is-visible' : ''}${i === frames.frame ? ' flash' : ''}`}
              aria-hidden={!visible}
              initial={false}
              animate={{ opacity: visible ? 1 : 0, y: visible ? 0 : -8 }}
              transition={transitionFor(frames, { duration: 0.3, ease: 'easeOut' })}
            >
              {i > 0 && (
                <span className="derivation__arrow" aria-hidden="true">
                  ↓
                </span>
              )}
              <div className="derivation__row">
                <span className={`derivation__text${line.highlight ? ` pen pen--${line.highlight}` : ''}`}>
                  <MathText text={line.text} />
                  {line.highlight && <span className="sr-only"> (highlighted {HIGHLIGHT_NAMES[line.highlight]})</span>}
                </span>
                {line.note && <span className="derivation__note">{line.note}</span>}
              </div>
            </motion.li>
          );
        })}
      </ol>
    </AnimatedDiagram>
  );
}
