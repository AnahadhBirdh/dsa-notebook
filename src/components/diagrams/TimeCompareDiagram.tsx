// `time-compare` (animated): rows of input → iterations → execution time, each with a bar on a
// LOG scale of seconds, so 10 sec and 317 years can share one picture (docs/LESSON_FORMAT.md).
//   rows[] { input, iterations, time, seconds, approach?, source?, ladder? }, footnote?
// Frames: one per row: the row appears, then its bar grows. The axis (1 sec … 100 years) is
// always shown. The texts are the file's, exactly; `seconds` is only used for the bar length.
// How the bar widths are computed: see src/lib/logScale.ts.

import { motion } from 'motion/react';
import { logDomain } from '../../lib/logScale';
import type { TimeCompareDiagram as TimeCompareData } from '../../types/lesson';
import { MathText } from '../lesson/MathText';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { transitionFor, useFrames } from './animation/useFrames';
import { useNarration } from './diagramContext';
import { LogAxis, LogBar } from './LogScale';
import { IsoTray } from '../scenes/IsoTray';

export function TimeCompareDiagram({ diagram }: { diagram: TimeCompareData }) {
  const { rows, footnote } = diagram;
  const frames = useFrames(rows.length, diagram.animation);
  const narration = useNarration(diagram);
  const domain = logDomain(rows.map((row) => row.seconds));
  const fastest = Math.min(...rows.map((row) => row.seconds));

  // UI v2.4: the current row in the 1-second tray (10⁸ iterations = 1 s), its log-scale bars under it
  const cur = rows[Math.min(frames.frame, rows.length - 1)];
  const tiles = cur
    ? [
        { label: 'ITERATIONS', value: cur.iterations },
        { label: 'TIME', value: cur.time },
      ]
    : [];
  return (
    <AnimatedDiagram frames={frames} narration={narration[frames.frame]} tiles={tiles}>
      {cur && <IsoTray className="is-compact" iterations={cur.seconds * 1e8} label={`${cur.input}: ${cur.time}`} />}
      <div className="tc">
        {rows.map((row, r) => {
          const visible = r <= frames.frame;
          return (
            <motion.div
              key={r}
              className="tc-row"
              aria-hidden={!visible}
              {...(r === frames.frame ? { 'data-bubble-anchor': '' } : {})}
              initial={false}
              animate={{ opacity: visible ? 1 : 0, y: visible ? 0 : 6 }}
              transition={transitionFor(frames, { duration: 0.3 })}
            >
              <div className="tc-row__head">
                <span className="tc-row__input">
                  <MathText text={row.input} />
                </span>
                {row.approach && <span className="tc-row__approach">{row.approach}</span>}
                {row.source !== undefined && <span className="source-label">page {row.source}</span>}
              </div>
              <p className="tc-row__facts">
                <MathText text={row.iterations} />
                <span className="tc-row__arrow" aria-hidden="true">
                  {' '}→{' '}
                </span>
                <span className="sr-only">, time: </span>
                <strong>
                  <MathText text={row.time} />
                </strong>
              </p>
              <LogBar
                seconds={row.seconds}
                domain={domain}
                grown={visible}
                delay={0.3}
                instant={frames.reducedMotion}
                tone={row.seconds === fastest && rows.length > 1 ? 'fast' : 'slow'}
              />
              {row.ladder && (
                <ol className="tc-ladder" aria-label="Chain">
                  {row.ladder.map((step, k) => (
                    <li key={k}>{step}</li>
                  ))}
                </ol>
              )}
            </motion.div>
          );
        })}
        <LogAxis domain={domain} />
        {footnote && (
          <p className="tc-footnote">
            <MathText text={footnote} />
          </p>
        )}
      </div>
    </AnimatedDiagram>
  );
}
