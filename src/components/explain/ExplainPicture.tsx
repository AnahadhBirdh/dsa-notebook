// "Explain my code": the picture for the current frame (docs/EXPLAIN_MY_CODE.md "Choosing the
// picture"). Same looks as the lesson diagrams (loop-run's value track, value bar and iteration
// table; v2-arrays cells) plus the new call stack. Each one is drawn from the trace events up to the
// frame, so it always shows the same moment as the narration, the code line and the Variables.

import { AnimatePresence, motion } from 'motion/react';
import { useMemo } from 'react';
import type { TraceEvent } from '../../playground/interpreter';
import type { ExplainFrame } from '../../lib/explain/frames';
import { PICTURE_NAMES, type PictureFacts } from '../../lib/explain/picture';
import { arraysNow, rangeState, roundsSoFar, stackState, tableState, trackState } from '../../lib/explain/pictureState';
import { ArrayCells } from '../lesson/VariablesPanel';
import { transitionFor, type Frames } from '../diagrams/animation/useFrames';

interface Props {
  facts: PictureFacts;
  events: readonly TraceEvent[];
  frame: ExplainFrame;
  /** All frames up to now (the step list). */
  history: readonly ExplainFrame[];
  entryCall: string;
  frames: Frames;
  /** The function this chapter belongs to (a recursive range search counts its calls as rounds). */
  fn: string;
}

export function ExplainPicture({ facts, events, frame, history, entryCall, frames, fn }: Props) {
  const upto = frame.event;
  return (
    <div className="ex-pic">
      <p className="ex-pic__chip">Picture: {PICTURE_NAMES[facts.picture]}</p>
      {upto < 0 ? (
        <p className="ex-pic__empty">Nothing has run yet.</p>
      ) : facts.picture === 'range-cells' && facts.range ? (
        <RangeCells events={events} upto={upto} facts={facts} fn={fn} />
      ) : facts.picture === 'call-stack' ? (
        <CallStack events={events} upto={upto} entryCall={entryCall} frames={frames} />
      ) : facts.picture === 'iterations-table' && facts.loopLine && facts.inner ? (
        <IterationTable events={events} upto={upto} facts={facts} frames={frames} />
      ) : facts.picture === 'array-cells' ? (
        <Cells events={events} upto={upto} facts={facts} />
      ) : (facts.picture === 'value-track' || facts.picture === 'value-bar') && facts.loopLine && facts.variable ? (
        <Track events={events} upto={upto} facts={facts} frames={frames} bar={facts.picture === 'value-bar'} />
      ) : (
        <StepList history={history} />
      )}
      {frame.stamp && <Stamp frame={frame} frames={frames} />}
    </div>
  );
}

function Stamp({ frame, frames }: { frame: ExplainFrame; frames: Frames }) {
  const text = { infinite: '∞ infinite loop', error: '⚠ stopped', overflow: '⚠ int overflow', recursion: '⚠ recursion too deep', cut: '… first 2,000 steps' }[frame.stamp ?? 'error'];
  return (
    <motion.p
      className={`lrun__stamp ex-stamp is-${frame.stamp}`}
      initial={{ scale: 1.4, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={transitionFor(frames, { duration: 0.3 })}
    >
      {text}
    </motion.p>
  );
}

/** The values the loop variable takes, the current one ringed, and a round counter (like loop-run). */
function Track({ events, upto, facts, frames, bar }: { events: readonly TraceEvent[]; upto: number; facts: PictureFacts; frames: Frames; bar: boolean }) {
  const s = useMemo(() => trackState(events, upto, facts.loopLine as number, facts.variable as string, facts.bound), [events, upto, facts]);
  const v = facts.variable as string;
  const all = s.exit !== null ? [...s.values, s.exit] : s.values;
  const chips: (string | null)[] = all.length > 8 ? [...all.slice(0, 3), null, ...all.slice(-3)] : all;
  const now = Number(s.now);
  // the bar's full length: the start value for a shrinking loop (halving from N), else the bound (N)
  const start = Number(s.values[0]);
  const full = facts.shrinks ? start : Number(s.bound);
  const fullLabel = facts.shrinks ? `started at ${s.values[0] ?? '?'}` : `${facts.bound !== s.bound ? `${facts.bound} = ` : ''}${s.bound}`;
  return (
    <div className="lrun__single">
      <div className="lrun__track" aria-label={`${v} takes the values ${all.join(', ') || '(none yet)'}`}>
        <span className="lrun__var">{v}:</span>
        {chips.length === 0 && <span className="pg-muted">not checked yet</span>}
        {chips.map((x, i) =>
          x === null ? (
            <span key={`gap-${i}`} className="lrun__chip is-gap">
              …
            </span>
          ) : (
            <span key={`${i}-${x}`} className={`lrun__chip${i === chips.length - 1 ? ' is-current' : ''}${i === chips.length - 1 && s.exit !== null ? ' is-false' : ''}`}>
              {x}
            </span>
          ),
        )}
      </div>
      {bar && Number.isFinite(now) && Number.isFinite(full) && full > 0 && (
        <div className="lrun__bar" aria-hidden="true">
          <motion.div
            className="lrun__bar-fill"
            initial={false}
            animate={{ width: `${Math.max(0, Math.min(100, (now / full) * 100))}%` }}
            transition={transitionFor(frames, { duration: 0.45, ease: 'easeOut' })}
          />
          <span className="ex-bar__mark" />
          <span className="lrun__bar-label">
            {v} = {s.now} · {fullLabel}
          </span>
        </div>
      )}
      <p className="lrun__counts">
        <span>
          Rounds so far: <strong>{s.rounds}</strong>
        </span>
        {s.now !== null && (
          <span>
            {v} now: <strong>{s.now}</strong>
          </span>
        )}
      </p>
    </div>
  );
}

/** One row per outer round: the inner values and count; Outer / Inner / Total (like code-run). */
function IterationTable({ events, upto, facts, frames }: { events: readonly TraceEvent[]; upto: number; facts: PictureFacts; frames: Frames }) {
  const inner = facts.inner as { line: number; variable: string | null };
  const t = useMemo(() => tableState(events, upto, facts.loopLine as number, inner.line, facts.variable ?? 'i', inner.variable ?? 'j'), [events, upto, facts, inner]);
  return (
    <div>
      <div className="lrun__table-wrap">
        <table className="lrun__table">
          <thead>
            <tr>
              <th scope="col">{facts.variable ?? 'outer'}</th>
              <th scope="col">{inner.variable ?? 'inner'}</th>
              <th scope="col">count</th>
            </tr>
          </thead>
          <tbody>
            {t.rows.map((r, k) => (
              <motion.tr
                key={k}
                className={k === t.rows.length - 1 ? 'is-current' : undefined}
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={transitionFor(frames, { duration: 0.25 })}
              >
                <td>{r.outer}</td>
                <td>{r.count === 0 ? '—' : `${r.values.join(' ')}${r.count > r.values.length ? ' …' : ''}`}</td>
                <td>
                  <strong>{r.count}</strong>
                </td>
              </motion.tr>
            ))}
            {t.rows.length === 0 && (
              <tr>
                <td colSpan={3} className="pg-muted">
                  The outer loop has not started yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="lrun__counts">
        <span>
          Outer: <strong>{t.outer}</strong>
        </span>
        <span>
          Inner: <strong>{t.inner}</strong>
        </span>
        <span>
          Total: <strong>{t.total}</strong>
        </span>
      </p>
    </div>
  );
}

/** The array(s) the loop walks through, with the index pointer and the read / written cell. */
function Cells({ events, upto, facts }: { events: readonly TraceEvent[]; upto: number; facts: PictureFacts }) {
  const arrays = useMemo(() => arraysNow(events, upto, facts.arrays), [events, upto, facts.arrays]);
  const rounds = facts.loopLine ? roundsSoFar(events, upto, facts.loopLine) : null;
  return (
    <div className="ex-cells">
      {arrays.length === 0 && <p className="pg-muted">No array yet.</p>}
      {arrays.map((a) => (
        <div key={a.name} className="ex-cells__one">
          <p className="ex-cells__name">
            <code>{a.name}</code>
          </p>
          <ArrayCells name={a.name} array={a.array} />
        </div>
      ))}
      {rounds !== null && (
        <p className="lrun__counts">
          <span>
            Rounds so far: <strong>{rounds}</strong>
          </span>
        </p>
      )}
    </div>
  );
}

/** Frames pushed and popped: each with its arguments and values; the answer travels down. */
function CallStack({ events, upto, entryCall, frames }: { events: readonly TraceEvent[]; upto: number; entryCall: string; frames: Frames }) {
  const s = useMemo(() => stackState(events, upto, entryCall), [events, upto, entryCall]);
  const t = transitionFor(frames, { duration: 0.3 });
  return (
    <div className="ex-stack">
      <p className="lrun__counts">
        <span>
          Calls open: <strong>{s.depth}</strong>
        </span>
        <span>
          Deepest so far: <strong>{s.maxDepth}</strong>
        </span>
      </p>
      {/* the newest call on top, like a stack of plates */}
      <ol className="ex-stack__frames" aria-label="Call stack, newest call first">
        <AnimatePresence initial={false}>
          {[...s.frames].reverse().map((f, k) => {
            const top = k === 0;
            const returning = top && s.returning !== null;
            return (
              <motion.li
                key={`${s.frames.length - 1 - k}-${f.label}`}
                className={`ex-frame${top ? ' is-current' : ' is-waiting'}${returning ? ' is-returning' : ''}`}
                initial={{ opacity: 0, y: -16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -16 }}
                transition={t}
              >
                <p className="ex-frame__label">
                  <code>{f.label}</code> <span className="ex-frame__state">{returning ? 'returning' : top ? 'running' : 'waiting'}</span>
                </p>
                {f.vars.length > 0 && (
                  <p className="ex-frame__vars">
                    {f.vars.map((v) => (
                      <span key={v.name}>
                        {v.name} = <strong>{v.value}</strong>
                      </span>
                    ))}
                  </p>
                )}
                {returning && s.returning?.value !== null && (
                  <motion.p className="ex-frame__ret" initial={{ y: -6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={t}>
                    returns <strong>{s.returning?.value}</strong> ↓
                  </motion.p>
                )}
                {!top && f.got && (
                  <p className="ex-frame__got">
                    got <strong>{f.got.value}</strong> from <code>{f.got.from}</code>
                  </p>
                )}
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ol>
    </div>
  );
}

/** No loops, no recursion: one line per statement that ran, the newest highlighted. */
function StepList({ history }: { history: readonly ExplainFrame[] }) {
  const shown = history.slice(-8);
  return (
    <ol className="ex-steps" start={history.length - shown.length + 1}>
      {shown.map((f, k) => (
        <li key={history.length - shown.length + k} className={k === shown.length - 1 ? 'is-current' : undefined}>
          {f.say.replace(/\*\*/g, '').replace(/`/g, '')}
        </li>
      ))}
    </ol>
  );
}

/** Binary search: lo, mid and hi above the cells; the live range shaded, the discarded part greyed. */
function RangeCells({ events, upto, facts, fn }: { events: readonly TraceEvent[]; upto: number; facts: PictureFacts; fn: string }) {
  const shape = facts.range as NonNullable<PictureFacts['range']>;
  const s = useMemo(() => rangeState(events, upto, shape, fn), [events, upto, shape, fn]);
  const inRange = (k: number) => s.lo !== null && s.hi !== null && k >= s.lo && k <= s.hi;
  const label = (k: number) => [k === s.lo ? shape.lo : null, k === s.mid ? shape.mid : null, k === s.hi ? shape.hi : null].filter(Boolean).join(' ');
  return (
    <div className="ex-range">
      {s.cells.length === 0 ? (
        <p className="pg-muted">The array is not in this function yet.</p>
      ) : (
        <div className="ex-range__wrap">
          <table className="ex-range__table" aria-label={`${s.name ?? 'array'}: the live range is ${shape.lo} = ${s.lo ?? '?'} to ${shape.hi} = ${s.hi ?? '?'}${s.mid !== null ? `, ${shape.mid} = ${s.mid}` : ''}`}>
            <tbody>
              <tr className="ex-range__pointers" aria-hidden="true">
                {s.cells.map((_, k) => (
                  <td key={k} className={k === s.mid ? 'is-mid' : undefined}>
                    {label(k)}
                    {label(k) ? ' ↓' : ''}
                  </td>
                ))}
              </tr>
              <tr>
                {s.cells.map((c, k) => (
                  <td key={k} className={`ex-range__cell${inRange(k) ? ' is-live' : ' is-out'}${k === s.mid ? ' is-mid' : ''}`}>
                    {c}
                  </td>
                ))}
              </tr>
              <tr className="ex-range__indexes" aria-hidden="true">
                {s.cells.map((_, k) => (
                  <td key={k}>{k}</td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
      <p className="lrun__counts">
        <span>
          Round: <strong>{s.rounds}</strong>
        </span>
        <span>
          {shape.lo} = <strong>{s.lo ?? '—'}</strong>
        </span>
        <span>
          {shape.mid} = <strong>{s.mid ?? '—'}</strong>
        </span>
        <span>
          {shape.hi} = <strong>{s.hi ?? '—'}</strong>
        </span>
        {s.lo !== null && s.hi !== null && (
          <span>
            Range size: <strong>{Math.max(0, s.hi - s.lo + 1)}</strong>
          </span>
        )}
      </p>
    </div>
  );
}
