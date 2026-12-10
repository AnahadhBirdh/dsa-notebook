// `trace-table` (animated): a dry-run table revealed one row per frame (docs/LESSON_FORMAT.md).
//   header?, columns[], rows[] { cells[], status?: ok | false | break | error, markCell? },
//   footer?, fix?
// Frames: one per row, then one for the footer (if any), then one for the fix (if any).
//   false → red mark on rows[r].cells[markCell]  (condition not met; nothing happens)
//   break → red mark + a "break" stamp           (the loop ends)
//   error → red mark + ✗                          (a wrong result); `fix` then shows in green
// All values come from the file, exactly as written (a `mine` row: the student's own number, added
// by "Change the numbers", drawn highlighted).
//
// A real <table> (screen readers can navigate it). Every row is laid out from the start and
// future rows are invisible, so the table keeps its size while it plays.

import { motion } from 'motion/react';
import type { TraceRow, TraceTableDiagram as TraceTableData } from '../../types/lesson';
import { MathText } from '../lesson/MathText';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { transitionFor, useFrames } from './animation/useFrames';
import { useNarration } from './diagramContext';

const MARK_MEANING: Record<NonNullable<TraceRow['status']>, string> = {
  ok: '',
  false: 'condition false',
  break: 'loop stops here',
  error: 'wrong result',
};

export function TraceTableDiagram({ diagram }: { diagram: TraceTableData }) {
  const { header, columns, rows, footer, fix } = diagram;
  const footerFrame = footer !== undefined ? rows.length : -1;
  const fixFrame = fix !== undefined ? rows.length + (footer !== undefined ? 1 : 0) : -1;
  const frameCount = rows.length + (footer !== undefined ? 1 : 0) + (fix !== undefined ? 1 : 0);
  const frames = useFrames(frameCount, diagram.animation);
  const narration = useNarration(diagram);
  const fade = transitionFor(frames, { duration: 0.3, ease: 'easeOut' });

  return (
    <AnimatedDiagram frames={frames} narration={narration[frames.frame]}>
      <div className="trace">
        <div className="trace__scroll" tabIndex={0} role="region" aria-label={`Dry-run table${header ? `, ${header}` : ''} (scrolls sideways)`}>
          <table className="trace__table">
            {header && (
              <caption className="trace__header">
                <MathText text={header} />
              </caption>
            )}
            <thead>
              <tr>
                {columns.map((column, c) =>
                  column.trim() === '' ? (
                    <td key={c} aria-hidden="true" />
                  ) : (
                    <th key={c} scope="col">
                      <MathText text={column} />
                    </th>
                  ),
                )}
                <th scope="col" className="trace__status-col">
                  <span className="sr-only">Result</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, r) => {
                const visible = r <= frames.frame;
                const status = row.status ?? 'ok';
                return (
                  <motion.tr
                    key={r}
                    className={`trace__row trace__row--${status}${row.mine ? ' is-mine' : ''}${r === frames.frame ? ' flash' : ''}`}
                    aria-hidden={!visible}
                    initial={false}
                    animate={{ opacity: visible ? 1 : 0 }}
                    transition={fade}
                  >
                    {row.cells.map((cell, c) => {
                      const mine = row.mine && c === 0;
                      const marked = row.markCell === c && status !== 'ok';
                      return (
                        <td key={c} className={marked ? 'is-marked' : undefined}>
                          {mine && <span className="sr-only">Your number: </span>}
                          <span className="trace__cell">
                            <MathText text={cell} />
                          </span>
                          {marked && <span className="sr-only"> ({MARK_MEANING[status]})</span>}
                        </td>
                      );
                    })}
                    <td className="trace__status-col">
                      {status === 'break' && <span className="trace__stamp">break</span>}
                      {status === 'error' && (
                        <span className="trace__cross" title="wrong result">
                          ✗<span className="sr-only"> wrong result</span>
                        </span>
                      )}
                    </td>
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {footer !== undefined && (
          <motion.p
            className="trace__footer"
            aria-hidden={frames.frame < footerFrame}
            {...(frames.frame === footerFrame ? { 'data-bubble-anchor': '' } : {})}
            initial={false}
            animate={{ opacity: frames.frame >= footerFrame ? 1 : 0 }}
            transition={fade}
          >
            <MathText text={footer} />
          </motion.p>
        )}
        {fix !== undefined && (
          <motion.p
            className="trace__fix"
            aria-hidden={frames.frame < fixFrame}
            {...(frames.frame === fixFrame ? { 'data-bubble-anchor': '' } : {})}
            initial={false}
            animate={{ opacity: frames.frame >= fixFrame ? 1 : 0, y: frames.frame >= fixFrame ? 0 : 6 }}
            transition={fade}
          >
            <span aria-hidden="true">✓ </span>
            <span className="sr-only">Correction: </span>
            <MathText text={fix} />
          </motion.p>
        )}
      </div>
    </AnimatedDiagram>
  );
}
