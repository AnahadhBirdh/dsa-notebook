// Step through the student's code (docs/PLAYGROUND.md, "Trace"): one recorded event per frame,
// played with the shared animation controls. The editor highlights the event's line, the shared
// Variables panel shows every variable (changed ones flash, old value struck through, the tested
// condition marked), and the narration is generated from the event. All from real execution, so
// line, variables and words always agree.

import { useEffect, useMemo } from 'react';
import type { TraceEvent } from '../../playground/interpreter';
import { narrateEvent, traceRows } from '../../playground/narrate';
import { AnimationControls } from '../diagrams/animation/AnimationControls';
import { useFrames } from '../diagrams/animation/useFrames';
import { NarrationBox } from '../guide/NarrationBox';
import { VariablesPanel } from '../lesson/VariablesPanel';

interface TraceViewProps {
  events: TraceEvent[];
  runId: number;
  /** Tells the editor which line to highlight. */
  onLine: (line: number | null) => void;
  /** An error that stopped the program after the last event. */
  error: string | null;
}

export function TraceView({ events, runId, onLine, error }: TraceViewProps) {
  const frames = useFrames(events.length, { autoplay: false, intervalMs: 1800 }, { initialStepByStep: true, resetKey: String(runId) });
  const event = events[frames.frame] as TraceEvent;
  const prev = frames.frame > 0 ? (events[frames.frame - 1] ?? null) : null;
  const rows = useMemo(() => traceRows(event, prev), [event, prev]);

  useEffect(() => {
    onLine(event.line);
  }, [event, onLine]);
  useEffect(() => () => onLine(null), [onLine]);

  return (
    <div className="pg-trace">
      <p className="pg-trace__count">
        Step {frames.frame + 1} of {events.length}
      </p>
      <NarrationBox text={narrateEvent(event)} flashKey={frames.frame} />
      <VariablesPanel rows={rows} />
      <p className="pg-output__label">Output so far</p>
      <pre className="pg-output__text is-small" tabIndex={0}>
        {event.output === '' ? <span className="pg-muted">(nothing yet)</span> : event.output}
      </pre>
      {frames.isLast && error && (
        <p className="pg-error" role="alert">
          {error}
        </p>
      )}
      <AnimationControls frames={frames} />
    </div>
  );
}
