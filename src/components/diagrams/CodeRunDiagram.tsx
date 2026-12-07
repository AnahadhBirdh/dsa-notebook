// `code-run` (docs/LESSON_FORMAT.md): runs the step's code with the playground interpreter (in a
// Web Worker, so an infinite loop can't freeze the page) and animates the REAL execution.
//   view "trace"       line by line, with the Variables panel and generated narration
//   view "iterations"  the notes' "i | inner values | count" table, row by row, with counters
// If the notes' code is not valid C++ as written (e.g. 2^N meaning a power), the error is shown
// like the playground shows it, explained, and the step's `runAs` runs instead; that version is in
// a collapsible "Runnable version (Extra)" panel with the changed lines marked. The notes' code
// panel always shows the notes' code, unchanged.

import { motion, type Transition } from 'motion/react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useCodeHighlight } from '../../lib/codeHighlight';
import { argStrings, buildCodeRun, changedLines, DIAGRAM_RUNAWAY, mapRunAsLines, usesRunAs, type CallBox, type CodeRunPlan, type RunLike } from '../../lib/codeRun';
import { runJob } from '../../playground/runner';
import { langOfTag } from '../../lang';
import { scrollWithin } from '../../lib/scrollWithin';
import type { CodeRunDiagram as CodeRunData } from '../../types/lesson';
import { ExtraLabel } from '../lesson/ExtraBox';
import { tokenizeCode } from '../lesson/codeTokens';
import { SummarySlots } from './LoopRunDiagram';
import { TraceBoard } from './TraceBoard';
import { TraceScene, type ArrayRunInfo } from './TraceScene';
import { arrayKey, convergingPair, defaultView, pointerTones } from '../../lib/arrayScene';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { useV25Page } from '../../lib/v25';
import { createPortal } from 'react-dom';
import { useSlot } from '../../lib/useSlot';
import { transitionFor, useFrames } from './animation/useFrames';
import { useDiagramContext } from './diagramContext';
import { IsoStrip } from '../scenes/IsoStrip';
import { CallStackScene } from '../scenes/CallStackScene';
import { usePredictGate } from '../../user/predict';

type Load = { status: 'loading' } | { status: 'done'; plan: CodeRunPlan } | { status: 'failed'; message: string };

/** With `scenarios`: tabs ("Best case" / "Worst case"), each running the code with its own args. */
export function CodeRunDiagram({ diagram }: { diagram: CodeRunData }) {
  const [tab, setTab] = useState(0);
  const id = useId();
  const v25 = useV25Page();
  const slot = useSlot('stage-switch-slot');
  const scenarios = diagram.scenarios;
  if (!scenarios) return <CodeRunView diagram={diagram} args={diagram.args} scenario={null} />;
  const current = scenarios[tab] ?? scenarios[0];
  const tabs = (
    <div className="gc-tabs" role="tablist" aria-label="Inputs to run">
      {scenarios.map((s, k) => (
        <button
          key={k}
          type="button"
          role="tab"
          id={`${id}-tab-${k}`}
          aria-selected={k === tab}
          aria-controls={`${id}-panel`}
          className={`gc-tab${k === tab ? ' is-active' : ''}`}
          onClick={() => setTab(k)}
        >
          {s.label}
        </button>
      ))}
    </div>
  );
  const argsText = Object.entries(current?.args ?? {})
    .map(([k, v]) => `${k} = ${Array.isArray(v) ? `[${v.join(', ')}]` : String(v)}`)
    .join(' · ');
  const argsLine = (
    <p className="crun-args" title={argsText} data-overflow-ok="">
      {argsText}
    </p>
  );
  // UI v2.5: the tabs and the inputs sit in the title row (they never take rows from the scene)
  const head = v25 && slot ? createPortal(<div className="crun-scenarios__head">{tabs}{argsLine}</div>, slot) : null;
  return (
    <div className="crun-scenarios">
      {head ?? (
        <>
          {tabs}
        </>
      )}
      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${tab}`}>
        {!head && argsLine}
        <CodeRunView key={tab} diagram={diagram} args={current?.args} scenario={current ?? null} />
      </div>
    </div>
  );
}

function CodeRunView({ diagram, args, scenario }: { diagram: CodeRunData; args: CodeRunData['args']; scenario: { say?: string } | null }) {
  const context = useDiagramContext();
  const code = context?.step.code?.content ?? '';
  const lang = langOfTag(context?.step.code?.language);
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const trace = (diagram.view ?? 'iterations') === 'trace' || diagram.infinite === true;

  // Run the notes' code; if it can't run as written, run the runnable version.
  useEffect(() => {
    let alive = true;
    const cancels: (() => void)[] = [];
    const go = async () => {
      // entry "main": the whole program; stdin: the program's Input box (docs/LESSON_FORMAT.md, Class 6.5)
      const input = (source: string) => ({ source, entry: diagram.entry ?? null, args: argStrings(args), runawayAt: DIAGRAM_RUNAWAY, lang, stdin: diagram.stdin ?? '' });
      const first = runJob(input(code), trace);
      cancels.push(first.cancel);
      const notes = await first.promise;
      if (!alive) return;
      if (!notes.ok) {
        setLoad({ status: 'failed', message: notes.message });
        return;
      }
      let runAs: RunLike | null = null;
      if (diagram.runAs && usesRunAs(diagram, notes.value)) {
        const second = runJob(input(diagram.runAs), trace);
        cancels.push(second.cancel);
        const r = await second.promise;
        if (!alive) return;
        if (r.ok) runAs = r.value;
      }
      setLoad({ status: 'done', plan: buildCodeRun(diagram, notes.value, runAs, scenario, code) });
    };
    void go();
    return () => {
      alive = false;
      cancels.forEach((c) => c());
    };
  }, [code, diagram, trace, args, scenario, lang]);

  const plan = load.status === 'done' ? load.plan : null;
  // Part 30: every 1D array / vector of the run: its pointers' colours, a pair walking toward each
  // other (the shaded range), and Cells or Bars to start with
  const arrays = useMemo(() => {
    const out = new Map<string, ArrayRunInfo>();
    if (!plan) return out;
    const all = plan.frames.map((f) => f.rows);
    for (const rows of all)
      for (const r of rows ?? [])
        if (r.array && r.array.dims.length === 1 && !out.has(r.name)) out.set(r.name, { pair: convergingPair(all, r.name), tones: pointerTones(all, r.name), view: defaultView(r.name, code) });
    return out;
  }, [plan, code]);
  const firstArray = [...arrays.entries()][0];
  const arrayKeyLines = firstArray && trace ? arrayKey([...firstArray[1].tones.keys()], firstArray[1].pair !== null) : undefined;
  const frames = useFrames(plan ? plan.frames.length : 1, diagram.animation, { resetKey: plan ? 'ready' : 'loading' });
  const frame = plan?.frames[frames.frame] ?? null;
  const isLast = plan !== null && frames.frame === plan.frames.length - 1;

  // The highlighted line and the Variables go to the notes' code panel (under the animation). When
  // the runnable version ran, its line is mapped to the matching line of the notes' code.
  const onNotes = plan?.source === 'notes';
  const lineMap = useMemo(() => (diagram.runAs ? mapRunAsLines(code, diagram.runAs) : null), [code, diagram.runAs]);
  const { setLine, setVariables } = useCodeHighlight();
  // a quiz ("guess first"): nothing of the run shows before the guess, not even the first line
  const { locked } = usePredictGate();
  useEffect(() => {
    if (locked) {
      setLine(null);
      setVariables(null);
      return;
    }
    const line = frame?.line ?? null;
    setLine(line === null ? null : onNotes || frame?.notesLine ? line : (lineMap?.[line - 1] ?? null));
    setVariables(frame?.rows ?? null);
  }, [onNotes, frame, lineMap, setLine, setVariables, locked]);
  useEffect(
    () => () => {
      setLine(null);
      setVariables(null);
    },
    [setLine, setVariables],
  );

  const narration = locked
    ? 'Make your guess first: then the code runs here, step by step.'
    : load.status === 'loading'
      ? 'Running the code…'
      : load.status === 'failed'
        ? `The code could not be run here: ${load.message}`
        : (frame?.say ?? '');
  // UI v2.4: a trace's variables as 3D boxes (value on top), or the call-stack boxes; the older
  // boards stay under Table. Tiles: the line, the step, the output so far.
  const isTrace = trace;
  const lastOut = frame?.output ? frame.output.trimEnd().split('\n').at(-1) : undefined;
  const tiles = isTrace && frame && !locked
    ? [
        { label: 'LINE', value: frame.line === null ? '—' : String(frame.line) },
        { label: 'STEPS', value: `${frames.frame + 1} / ${frames.count}` },
        ...(frame.output ? [{ label: 'OUTPUT', value: lastOut ?? '', note: 'last line printed' }] : []),
      ]
    : undefined;
  const scene3d = isTrace && frame && frame.kind !== 'error';
  const v25 = useV25Page();
  if (locked) {
    return (
      <AnimatedDiagram frames={frames} narration={narration}>
        <div className="crun">
          <p className="crun-locked">🔒 The run is hidden until you answer.</p>
        </div>
      </AnimatedDiagram>
    );
  }

  return (
    <AnimatedDiagram frames={frames} narration={narration} tiles={tiles} keyLines={v25 ? arrayKeyLines : undefined}>
      <div className="crun" {...(frame && (frame.kind === 'loops' || frame.kind === 'empty') ? { 'data-bubble-anchor': '' } : {})}>
        {frame?.kind === 'error' && (
          <p className="pg-error" role="alert" data-bubble-anchor="">
            {plan?.notesError ?? frame.say}
          </p>
        )}
        {frame?.table && (
          <div className="lrun__table-wrap">
            <table className="lrun__table">
              <thead>
                <tr>
                  <th scope="col">{frame.table.outerVar}</th>
                  <th scope="col">{frame.table.innerVar}</th>
                  <th scope="col">count</th>
                </tr>
              </thead>
              <tbody>
                {frame.table.rows.map((r, k) => (
                  <motion.tr
                    key={k}
                    className={k === (frame.table?.rows.length ?? 0) - 1 ? 'is-current flash' : undefined}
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
              </tbody>
            </table>
          </div>
        )}
        {frame?.table && (
          <p className="lrun__counts">
            <span>
              Outer loop: <strong>{frame.table.outer}</strong>
            </span>
            <span>
              Inner loop: <strong>{frame.table.inner}</strong>
            </span>
            <span>
              Total: <strong>{frame.table.total}</strong>
            </span>
          </p>
        )}
        {scene3d && frame?.stack ? (
          <CallStackScene state={{ frames: frame.stack.map((b) => ({ call: b.fn, vars: b.vars.map((v) => `${v.name} = ${v.value}`).join(' · '), returns: null })) as never, depth: frame.stack.length }} />
        ) : (
          frame?.stack && <CallBoxes boxes={frame.stack} transition={transitionFor(frames, { duration: 0.25 })} />
        )}
        {/* UI v2.5 section 4.4: the Variables card shows the plain values; the scene keeps the
            arrays (and memory, output, call boxes) */}
        {v25 ? (
          frame?.stack ? (
            frame.rows && frame.kind !== 'loops' && frame.rows.some((r) => r.array) && <TraceBoard rows={frame.rows.filter((r) => r.array)} />
          ) : (
            scene3d && frame?.rows && frame.kind !== 'loops' && <TraceScene rows={frame.rows} arrays={arrays} transition={transitionFor(frames, { duration: 0.35 })} />
          )
        ) : scene3d && !frame?.stack && frame?.rows && frame.rows.length > 0 && frame.kind !== 'loops' && !frame.rows.some((r) => r.array) ? (
          <IsoStrip
            items={frame.rows.map((r) => ({ top: r.value ?? '—', sub: r.name, tone: r.changed ? 'on' : r.tested ? 'good' : r.value === null ? 'later' : 'done' }))}
            perRow={6}
            height={300}
            label={`Variables: ${frame.rows.map((r) => `${r.name} = ${r.value ?? 'not set'}`).join(', ')}`}
          />
        ) : (
          /* UI v2.1: the variables and arrays drawn big in the scene (the step column has the panel too) */
          frame?.rows && frame.rows.length > 0 && frame.kind !== 'loops' && <TraceBoard rows={frame.rows} />
        )}
        {/* v2.5: an empty "Output so far" box would only take room from the scene (the Output card has it) */}
        {frame && !(v25 && frame.output === '') && (frame.kind === 'event' || frame.kind === 'gap' || frame.kind === 'infinite' || (frame.kind === 'error' && frame.output !== '')) && (
          <div>
            <p className="pg-output__label">Output so far</p>
            <pre className="pg-output__text is-big" tabIndex={0} {...(frame.printed ? { 'data-bubble-anchor': '' } : {})}>
              {frame.output === '' ? <span className="pg-muted">(nothing yet)</span> : frame.output}
            </pre>
          </div>
        )}
        {frame?.kind === 'infinite' && (
          <motion.p className="lrun__stamp" initial={{ scale: 1.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={transitionFor(frames, { duration: 0.3 })}>
            ∞ infinite loop
          </motion.p>
        )}
        {diagram.summary && <SummarySlots summary={diagram.summary} filled={isLast} />}
        {diagram.runAs && <RunnableVersion notes={code} runAs={diagram.runAs} note={diagram.runAsNote} open={false} line={plan?.source === 'runAs' && !frame?.notesLine ? (frame?.line ?? null) : null} />}
      </div>
    </AnimatedDiagram>
  );
}

/** The runnable version (Extra): the changed lines marked, the reason given; the line running now lit. */
function RunnableVersion({ notes, runAs, note, open, line }: { notes: string; runAs: string; note?: string; open: boolean; line: number | null }) {
  const lines = useMemo(() => tokenizeCode(runAs), [runAs]);
  const changed = useMemo(() => changedLines(notes, runAs), [notes, runAs]);
  // keep the running line in view by scrolling the panel around it (never the page)
  const pre = useRef<HTMLPreElement>(null);
  useEffect(() => {
    const active = pre.current?.querySelector<HTMLElement>('.code-line.is-active');
    if (active) scrollWithin(active);
  }, [line]);
  return (
    <details className="runas" open={open || undefined}>
      <summary>Runnable version (Extra)</summary>
      <ExtraLabel />
      {note && <p className="runas__note">{note}</p>}
      <pre ref={pre} className="runas__code" tabIndex={0} aria-label="Runnable version of the code">
        <code>
          {lines.map((tokens, k) => (
            <span key={k} className={`code-line${changed.has(k + 1) ? ' is-changed' : ''}${line === k + 1 ? ' is-active' : ''}`}>
              <span className="code-line__num" aria-hidden="true">
                {k + 1}
              </span>
              <span className="code-line__text">
                {tokens.map((t, j) =>
                  t.kind === 'plain' ? (
                    t.text
                  ) : (
                    <span key={j} className={`tok tok--${t.kind}`}>
                      {t.text}
                    </span>
                  ),
                )}
                {changed.has(k + 1) && <span className="sr-only"> (changed)</span>}
              </span>
              {'\n'}
            </span>
          ))}
        </code>
      </pre>
    </details>
  );
}

/**
 * The call stack as the notes draw it (callStack "boxes"): one box per call, the function's name on
 * top and its own variables inside, the newest call on top. main's a and sum's a are different boxes.
 */
function CallBoxes({ boxes, transition }: { boxes: CallBox[]; transition: Transition }) {
  const shown = [...boxes].reverse();
  return (
    <ol className="crun-stack" aria-label={`Call stack: ${shown.map((b) => b.fn).join(' on top of ')}`}>
      {shown.map((b, k) => (
        <motion.li
          key={`${boxes.length - k}-${b.fn}`}
          className={`crun-stack__box${k === 0 ? ' is-top' : ''}`}
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={transition}
        >
          <span className="crun-stack__fn">{b.fn}</span>
          <span className="crun-stack__vars">
            {b.vars.length === 0 ? <span className="pg-muted">no variables yet</span> : b.vars.map((v) => (
              <span key={v.name} className="crun-stack__var">
                {v.name} = <strong>{v.value}</strong>
              </span>
            ))}
          </span>
        </motion.li>
      ))}
    </ol>
  );
}
