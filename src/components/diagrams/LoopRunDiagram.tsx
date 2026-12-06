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
// One frame = one code event (init, check, body, update…), so line, Variables and narration agree.

import { motion } from 'motion/react';
import { useEffect, useMemo } from 'react';
import { useCodeHighlight } from '../../lib/codeHighlight';
import { loopCodeLine, type LoopFrame } from '../../lib/loops';
import { loopRun } from '../../lib/narration';
import { useReviewMode } from '../../lib/reviewMode';
import { loopVariables } from '../../lib/variables';
import type { Loop, LoopRunDiagram as LoopRunData, LoopSummary } from '../../types/lesson';
import { usePredictGate } from '../../user/predict';
import { GuideIcon } from '../guide/GuideIcon';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { transitionFor, useFrames, type Frames } from './animation/useFrames';
import { useDiagramContext, useNarration } from './diagramContext';
import { IsoStrip, type StripItem } from '../scenes/IsoStrip';
import { useSceneTable } from './animation/useSceneTable';
import type { CounterTile } from './animation/CounterTiles';

const loopLine = (l: Loop) =>
  l.kind === 'while'
    ? `while (${l.var} ${l.cond} ${l.bound})`
    : `for (${l.var} = ${l.start}; ${l.var} ${l.cond} ${l.bound}; ${l.update === '++' ? `${l.var}++` : l.update === '*2' ? `${l.var} = ${l.var}*2` : `${l.var} = ${l.var}/2`})`;

export function LoopRunDiagram({ diagram }: { diagram: LoopRunData }) {
  const context = useDiagramContext();
  const hasCode = context?.step.code !== undefined;
  const { result } = useMemo(() => loopRun(diagram, hasCode), [diagram, hasCode]);
  const narration = useNarration(diagram);
  const frames = useFrames(result.frames.length, diagram.animation);
  const f = result.frames[frames.frame] ?? (result.frames[0] as LoopFrame);
  const prev = frames.frame > 0 ? (result.frames[frames.frame - 1] ?? null) : null;
  const loop = diagram.loops[f.loop] as Loop;
  const isLast = frames.frame === result.frames.length - 1;

  // codeSync: the code line for this frame, and the Variables panel.
  const synced = diagram.codeSync !== undefined && context?.step.code !== undefined;
  const { setLine, setVariables } = useCodeHighlight();
  // Memoized: a line range is an object, and a new one every render would re-run the effect below.
  const line = useMemo(() => (synced ? loopCodeLine(diagram, f) : null), [synced, diagram, f]);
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

  // UI v2.4: a single loop is a 3D strip of its values with the variable as a cube (the chips and
  // the table stay under Table); the counters become tiles
  const single = !loop.body;
  const { table, switcher } = useSceneTable(single);
  const tiles: CounterTile[] | undefined = single ? singleTiles(loop, f) : undefined;
  if (single && !table)
    return (
      <AnimatedDiagram frames={frames} narration={narration[frames.frame]} tiles={tiles}>
        {switcher}
        <SingleLoop3D loop={loop} f={f} />
        {f.kind === 'infinite' && <p className="lrun__stamp">∞ infinite loop</p>}
        {diagram.summary && <SummarySlots summary={diagram.summary} filled={isLast} />}
      </AnimatedDiagram>
    );
  return (
    <AnimatedDiagram frames={frames} narration={narration[frames.frame]}>
      {switcher}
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

function SingleLoop({ diagram, f, frames }: { diagram: LoopRunData; f: LoopFrame; frames: Frames }) {
  const loop = diagram.loops[f.loop] as Loop;
  const values = f.track[loop.var] ?? [];
  const current = values.length - 1;
  const showBar = loop.update !== '++';
  const value = values[current] ?? 0;
  const stopped = f.kind === 'check-false';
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
              className={r === f.rows.length - 1 && f.level === 'inner' ? 'is-current flash' : undefined}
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

/**
 * The notes' "# Outer loop: / # Inner loop: / # Total:" slots, blank until the last frame.
 *   source "notes": the mentor's own answers (Class 4 fills them in), in the notes' style, "(notes, page X)"
 *   source "extra" (default): our answers, in the guide style, only after a "guess first" is answered
 */
export function SummarySlots({ summary, filled }: { summary: LoopSummary; filled: boolean }) {
  const review = useReviewMode();
  const { answered } = usePredictGate();
  const fromNotes = summary.source === 'notes';
  const show = filled && (fromNotes || answered);
  const slots = [
    ['# Outer loop', summary.outer],
    ['# Inner loop', summary.inner],
    ['# Total', summary.total],
  ].filter((s): s is [string, string] => s[1] !== undefined);
  return (
    <div className={`lrun__summary${show ? (fromNotes ? ' is-notes' : ` guide${review ? ' is-review' : ''}`) : ''}`}>
      {show &&
        (fromNotes ? (
          <p className="lrun__summary-src">From the notes (notes, page {summary.page})</p>
        ) : (
          <p className="guide__label">
            <GuideIcon />
            <span>Answer</span>
          </p>
        ))}
      {slots.map(([label, value]) => (
        <p key={label} className="lrun__slot">
          <span className="lrun__slot-label">{label}:</span>{' '}
          <span className={show ? 'lrun__slot-value flash' : 'lrun__slot-blank'}>{show ? value : '____'}</span>
        </p>
      ))}
      {filled && !show && <p className="lrun__slot-hint">Make your guess above to see the answers.</p>}
    </div>
  );
}

/** Iterations · the variable now · the last check (UI v2.4 tiles for one loop). */
function singleTiles(loop: Loop, f: LoopFrame): CounterTile[] {
  const values = f.track[loop.var] ?? [];
  const now = values[values.length - 1];
  const checked = f.kind === 'check-true' || f.kind === 'check-false';
  return [
    { label: 'ITERATIONS', value: String(f.counts[f.loop] ?? 0) },
    { label: `${loop.var} NOW`, value: now === undefined ? '—' : String(now) },
    {
      label: 'STOP CHECK',
      value: checked && f.value !== null ? `${f.value} ${loop.cond} ${f.boundValue ?? loop.bound}` : '—',
      note: checked ? (f.kind === 'check-false' ? '✗ false: the loop stops' : '✓ true: one more round') : undefined,
      tone: f.kind === 'check-false' ? 'bad' : checked ? 'good' : undefined,
    },
  ];
}

/** One loop as a 3D strip: a tile per value the variable takes, the variable as a cube on the newest. */
function SingleLoop3D({ loop, f }: { loop: Loop; f: LoopFrame }) {
  const values = f.track[loop.var] ?? [];
  const stopped = f.kind === 'check-false';
  // long runs: the first 5 and the last 4, with "…" between
  const shown: (number | null)[] = values.length > 12 ? [...values.slice(0, 5), null, ...values.slice(-4)] : values;
  const items: StripItem[] = shown.map((v, k) =>
    v === null ? { top: '…', tone: 'later' } : { top: String(v), tone: k === shown.length - 1 ? (stopped ? 'bad' : 'on') : 'done' },
  );
  if (items.length === 0) items.push({ top: '—', tone: 'later' });
  return <IsoStrip items={items} perRow={10} cursor={values.length ? items.length - 1 : null} cursorLabel={loop.var} height={360} label={`${loop.var} takes the values ${values.join(', ')}`} />;
}
