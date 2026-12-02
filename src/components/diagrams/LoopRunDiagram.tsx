// `loop-run` (animated, computed): runs the loops of a small piece of code with a sample N (and M)
// and counts the iterations (docs/LESSON_FORMAT.md). Frames and narration come from
// src/lib/loops.ts (the simulator) and src/lib/narration.ts (the templates).
//
// Picture: the loop line and what its body prints; a value track per loop variable (chips, the
// current value ringed); iteration counters; for *2 and /2 a bar whose length is value ÷ N; for
// nested loops the notes' "i | …" table (one row per outer value: the inner values and their count);
// the red "∞ infinite loop" stamp; on the last frame the notes' "# Outer loop / # Inner loop /
// # Total" slots filled in (guide style; the answers are Extra). codeSync drives the step's code
// highlight and the Variables panel (every loop variable + the condition tested now).

import { motion } from 'motion/react';
import { useEffect, useMemo } from 'react';
import { useCodeHighlight } from '../../lib/codeHighlight';
import type { LoopFrame } from '../../lib/loops';
import { loopRun } from '../../lib/narration';
import { useReviewMode } from '../../lib/reviewMode';
import { useSettings } from '../../lib/settings/settingsContext';
import { loopVariables } from '../../lib/variables';
import type { Loop, LoopRunDiagram as LoopRunData, LoopSyncLines } from '../../types/lesson';
import { GuideIcon } from '../guide/GuideIcon';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { transitionFor, useFrames, type Frames } from './animation/useFrames';
import { useDiagramContext, useNarration } from './diagramContext';

const loopLine = (l: Loop) =>
  l.kind === 'while'
    ? `while (${l.var} ${l.cond} ${l.bound})`
    : `for (${l.var} = ${l.start}; ${l.var} ${l.cond} ${l.bound}; ${l.update === '++' ? `${l.var}++` : l.update === '*2' ? `${l.var} = ${l.var}*2` : `${l.var} = ${l.var}/2`})`;

export function LoopRunDiagram({ diagram }: { diagram: LoopRunData }) {
  const context = useDiagramContext();
  const { result } = useMemo(() => loopRun(diagram), [diagram]);
  const narration = useNarration(diagram);
  const frames = useFrames(result.frames.length, diagram.animation);
  const f = result.frames[frames.frame] ?? (result.frames[0] as LoopFrame);
  const prev = frames.frame > 0 ? (result.frames[frames.frame - 1] ?? null) : null;
  const loop = diagram.loops[f.loop] as Loop;
  const isLast = frames.frame === result.frames.length - 1;

  // codeSync: the code line for this frame, and the Variables panel.
  const synced = diagram.codeSync !== undefined && context?.step.code !== undefined;
  const { setLine, setVariables } = useCodeHighlight();
  const line = synced ? lineFor(diagram, f) : null;
  const variables = useMemo(() => (synced ? loopVariables(diagram, f, prev) : null), [synced, diagram, f, prev]);
  useEffect(() => {
    setLine(line);
    setVariables(variables);
  }, [line, variables, setLine, setVariables]);
  useEffect(
    () => () => {
      setLine(null);
      setVariables(null);
    },
    [setLine, setVariables],
  );

  return (
    <AnimatedDiagram frames={frames} narration={narration[frames.frame]}>
      <div className="lrun">
        {diagram.loops.length > 1 && (
          <p className="lrun__which">
            Loop {f.loop + 1} of {diagram.loops.length}
          </p>
        )}
        <p className="lrun__code">
          <code>{loopLine(loop)}</code>
          {loop.label && <span className="lrun__label">→ {loop.label}</span>}
        </p>
        {loop.body ? <NestedTable diagram={diagram} f={f} frames={frames} /> : <SingleLoop diagram={diagram} f={f} frames={frames} />}

        <p className="lrun__counts">
          {diagram.loops.map((l, i) => (
            <span key={i} className={i === f.loop ? 'is-current' : undefined}>
              {diagram.loops.length > 1 ? `loop ${i + 1}` : l.var}: <strong>{f.counts[i] ?? 0}</strong> iterations
              {l.body ? (
                <>
                  {' '}
                  · inner {l.body.var}: <strong>{f.counts[`${i}:inner`] ?? 0}</strong>
                </>
              ) : null}
            </span>
          ))}
        </p>

        {f.kind === 'infinite' && (
          <motion.p className="lrun__stamp" initial={{ scale: 1.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={transitionFor(frames, { duration: 0.3 })}>
            ∞ infinite loop
          </motion.p>
        )}

        {diagram.summary && <SummarySlots summary={diagram.summary} filled={isLast} />}
      </div>
    </AnimatedDiagram>
  );
}

/** The code line to highlight: check on start / stop / gap, body on an iteration, update when stuck. */
function lineFor(d: LoopRunData, f: LoopFrame): number | null {
  const sync = d.codeSync ?? {};
  const loop = d.loops[f.loop] as Loop;
  const linesOf = (name: string) => {
    const v = sync[name];
    return typeof v === 'object' ? (v as LoopSyncLines) : null;
  };
  const own = linesOf(loop.var);
  const end = typeof sync.end === 'number' ? sync.end : null;
  switch (f.kind) {
    case 'start':
    case 'stop':
      return own?.check ?? null;
    case 'iteration':
    case 'gap':
      return own?.body ?? own?.check ?? null;
    case 'infinite':
      return own?.update ?? own?.check ?? null;
    case 'outer': {
      const inner = loop.body ? linesOf(loop.body.var) : null;
      return inner?.body ?? inner?.check ?? own?.body ?? null;
    }
    case 'summary':
      return end;
  }
}

function SingleLoop({ diagram, f, frames }: { diagram: LoopRunData; f: LoopFrame; frames: Frames }) {
  const loop = diagram.loops[f.loop] as Loop;
  const values = f.track[loop.var] ?? [];
  const current = values.length - 1;
  const showBar = loop.update !== '++';
  const value = values[current] ?? 0;
  const stopped = f.kind === 'stop';
  // Long runs: the first 3 and last 2 chips, with "…" between.
  const chips: (number | null)[] = values.length > 8 ? [...values.slice(0, 3), null, ...values.slice(-3)] : values;
  return (
    <div className="lrun__single">
      <div className="lrun__track" aria-label={`${loop.var} takes the values ${values.join(', ')}`}>
        <span className="lrun__var">{loop.var}:</span>
        {chips.map((v, i) =>
          v === null ? (
            <span key={`gap-${i}`} className="lrun__chip is-gap">
              …
            </span>
          ) : (
            <span
              key={`${i}-${v}`}
              className={`lrun__chip${i === chips.length - 1 ? ' is-current' : ''}${i === chips.length - 1 && stopped ? ' is-false' : ''}`}
            >
              {v}
            </span>
          ),
        )}
      </div>
      {showBar && (
        <div className="lrun__bar" aria-hidden="true">
          <motion.div
            className="lrun__bar-fill"
            initial={false}
            animate={{ width: `${Math.min(100, (value / Math.max(1, diagram.n)) * 100)}%` }}
            transition={transitionFor(frames, { duration: 0.45, ease: 'easeOut' })}
          />
          <span className="lrun__bar-label">
            {loop.var} = {value} · {loop.var} ÷ N = {value}/{diagram.n}
          </span>
        </div>
      )}
    </div>
  );
}

function NestedTable({ diagram, f, frames }: { diagram: LoopRunData; f: LoopFrame; frames: Frames }) {
  const loop = diagram.loops[f.loop] as Loop;
  const inner = loop.body as Loop;
  return (
    <div className="lrun__table-wrap">
      <table className="lrun__table">
        <thead>
          <tr>
            <th scope="col">{loop.var}</th>
            <th scope="col">{inner.var}</th>
            <th scope="col">count</th>
          </tr>
        </thead>
        <tbody>
          {f.rows.map((row, r) => (
            <motion.tr
              key={r}
              className={r === f.rows.length - 1 && f.kind === 'outer' ? 'is-current flash' : undefined}
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={transitionFor(frames, { duration: 0.25 })}
            >
              <td>{row.outer}</td>
              <td>
                {row.stale ? (
                  <span className="lrun__stale">
                    {inner.var} is already {row.start} → 0 times
                  </span>
                ) : row.inner.length > 12 ? (
                  `${row.inner.slice(0, 3).join(' ')} … ${row.inner.slice(-2).join(' ')}`
                ) : (
                  row.inner.join(' ')
                )}
              </td>
              <td>
                <strong>{row.count}</strong>
              </td>
            </motion.tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The notes' "# Outer loop: / # Inner loop: / # Total:" slots: blank, then filled on the last frame. */
function SummarySlots({ summary, filled }: { summary: NonNullable<LoopRunData['summary']>; filled: boolean }) {
  const { notesOnly } = useSettings();
  const review = useReviewMode();
  const slots = [
    ['# Outer loop', summary.outer],
    ['# Inner loop', summary.inner],
    ['# Total', summary.total],
  ].filter((s): s is [string, string] => s[1] !== undefined);
  return (
    <div className={`lrun__summary${filled && !notesOnly ? ` guide${review ? ' is-review' : ''}` : ''}`}>
      {filled && !notesOnly && (
        <p className="guide__label">
          <GuideIcon />
          Answer
        </p>
      )}
      {slots.map(([label, value]) => (
        <p key={label} className="lrun__slot">
          <span className="lrun__slot-label">{label}:</span>{' '}
          <span className={filled && !notesOnly ? 'lrun__slot-value flash' : 'lrun__slot-blank'}>{filled && !notesOnly ? value : '____'}</span>
        </p>
      ))}
    </div>
  );
}
