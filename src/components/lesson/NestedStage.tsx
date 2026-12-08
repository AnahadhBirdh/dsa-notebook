// The v2.4 stage for a two-level loop (docs/UI_V2_4.md sections 3–4): the scene card (bubble bar
// on top with Play / Pause and ‹ beat ›, the full-width nested-rows scene, three counter tiles),
// then Code and Variables / This row side by side. The rows come from the step's own numbers: the
// loop simulator for loop-run, a real run of the code (Web Worker) for code-run "iterations".
// Guess first: Play stays locked and the tiles' formulas hidden until the guess.
import { VariableMeaning } from './LessonContext';
import helpText from '../../data/help-text.json';
import { Help } from '../layout/Help';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { argStrings, buildCodeRun, DIAGRAM_RUNAWAY, usesRunAs, type RunLike } from '../../lib/codeRun';
import { innerValueAt, nestedRowsKey, rowsFromLoopRun, rowsFromTable, stepArgs, withCheck } from '../../lib/nestedRows';
import { registerPlayer, unregisterPlayer, updatePlayer } from '../../lib/playerBus';
import { langOfTag } from '../../lang';
import { runJob } from '../../playground/runner';
import { runScene } from '../../scenes/engine';
import { nestedRowsScene, rowCheck, type NestedRowsParams } from '../../scenes/nested-rows/machine';
import { fillCheck, loopCondition } from '../../lib/loopCheck';
import type { CodeRunDiagram, LoopRunDiagram, LoopSummary, Step } from '../../types/lesson';
import { usePredictGate } from '../../user/predict';
import { useFrames } from '../diagrams/animation/useFrames';
import { AnimationControls } from '../diagrams/animation/AnimationControls';
import { SceneFit } from '../diagrams/animation/SceneFit';
import { createPortal } from 'react-dom';
import { useSlot } from '../../lib/useSlot';
import { SceneKeyExtraContext, useV25Page, VARS_SLOT } from '../../lib/v25';
import { GuideText } from '../guide/GuideText';
import { NestedRowsScene } from '../scenes/NestedRowsScene';
import { useCodeHighlight } from '../../lib/codeHighlight';
import { useLaneCode } from '../../lib/laneCode';
import { MathText } from './MathText';

type Load = { status: 'loading' } | { status: 'ready'; params: NestedRowsParams } | { status: 'failed'; message: string };

/** The rows: at once for loop-run, after a real run for code-run. */
function useNestedParams(step: Step): Load {
  const d = step.diagram;
  const code = step.code?.content ?? '';
  const sync = useMemo<Load | null>(() => {
    if (d.type !== 'loop-run') return null;
    const p = rowsFromLoopRun(d as LoopRunDiagram, code);
    return p ? { status: 'ready', params: p } : { status: 'failed', message: 'This loop has no inner loop.' };
  }, [d, code]);
  const [ran, setRan] = useState<{ key: string; load: Load } | null>(null);
  const key = `${step.id}|${code}`;
  useEffect(() => {
    if (d.type !== 'code-run') return;
    const cd = d as CodeRunDiagram;
    let alive = true;
    const cancels: (() => void)[] = [];
    const lang = langOfTag(step.code?.language);
    const input = (source: string) => ({ source, entry: cd.entry ?? null, args: argStrings(cd.args), runawayAt: DIAGRAM_RUNAWAY, lang, stdin: cd.stdin ?? '' });
    const go = async () => {
      const first = runJob(input(code), false);
      cancels.push(first.cancel);
      const notes = await first.promise;
      if (!alive) return;
      if (!notes.ok) return setRan({ key, load: { status: 'failed', message: notes.message } });
      let runAs: RunLike | null = null;
      if (cd.runAs && usesRunAs(cd, notes.value)) {
        const second = runJob(input(cd.runAs), false);
        cancels.push(second.cancel);
        const r = await second.promise;
        if (!alive) return;
        if (r.ok) runAs = r.value;
      }
      const table = buildCodeRun(cd, notes.value, runAs, null, code).frames.at(-1)?.table;
      setRan({ key, load: table ? { status: 'ready', params: rowsFromTable(table, code) } : { status: 'failed', message: 'The run has no rows to show.' } });
    };
    void go();
    return () => {
      alive = false;
      cancels.forEach((c) => c());
    };
  }, [d, code, key, step.code?.language]);
  if (sync) return sync;
  return ran && ran.key === key ? ran.load : { status: 'loading' };
}

function Tile({ label, value, formula, tone, hint }: { label: string; value: number; formula?: string; tone?: 'total'; hint?: string }) {
  return (
    <div className={`v24-tile${tone ? ` is-${tone}` : ''}`}>
      <p className="v24-tile__label">{label}</p>
      <p className="v24-tile__row">
        <span className="v24-tile__value" data-overflow-ok="">{value}</span>
        {formula && (
          <span className="v24-tile__formula" data-overflow-ok="" title={formula}>
            <MathText text={formula} />
          </span>
        )}
      </p>
      {hint && <p className="v24-tile__hint">{hint}</p>}
    </div>
  );
}

export function NestedStage({ step }: { step: Step }) {
  const load = useNestedParams(step);
  if (load.status === 'loading') return <p className="v24-loading">Running the code…</p>;
  if (load.status === 'failed') return <p className="v24-loading">{load.message}</p>;
  return <NestedStageReady step={step} params={load.params} />;
}

function NestedStageReady({ step, params: raw }: { step: Step; params: NestedRowsParams }) {
  const params = useMemo(() => withCheck(raw, step), [raw, step]);
  const scene = useMemo(() => nestedRowsScene(params), [params]);
  const run = useMemo(() => runScene(scene), [scene]);
  const animation = 'animation' in step.diagram ? step.diagram.animation : undefined;
  const frames = useFrames(run.states.length, { ...animation, intervalMs: Math.min(animation?.intervalMs ?? 1100, 1100) }, { resetKey: step.id });
  const { answered } = usePredictGate();
  const state = run.states[frames.frame] ?? {};
  const beat = scene.beats[frames.frame];
  const say = run.says[frames.frame] ?? '';
  const summary: LoopSummary | undefined = 'summary' in step.diagram ? (step.diagram as LoopRunDiagram).summary : undefined;
  const args = stepArgs(step);
  const o = params.outerVar;
  const v = params.innerVar;

  // the page's keys (Space, ← →, R) drive this animation (lib/playerBus.ts)
  const playerId = useRef<number | null>(null);
  const { togglePlay, frame, count, playing, next, prev, restart } = frames;
  useEffect(() => {
    const id = registerPlayer({ toggle: togglePlay, next, prev, restart }, { frame, count, playing });
    playerId.current = id;
    return () => unregisterPlayer(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- registered once; kept current below
  }, []);
  useEffect(() => {
    if (playerId.current !== null) updatePlayer(playerId.current, { toggle: togglePlay, next, prev, restart }, { frame, count, playing });
  }, [togglePlay, next, prev, restart, frame, count, playing]);

  // the page's code panel (with "Open in Playground") sits under the card; its line follows the beat
  const v25 = useV25Page();
  const keyExtra = useContext(SceneKeyExtraContext);
  const slot = useSlot(VARS_SLOT);
  const laneCode = useLaneCode();
  const codePanel = v25 ? null : laneCode;
  const { setLine, setVariables } = useCodeHighlight();
  const line = frames.locked ? null : (beat?.line ?? null);
  useEffect(() => {
    setLine(line);
    setVariables(null);
  }, [line, setLine, setVariables]);

  const phase = String(state.phase ?? '');
  const thisRow =
    phase === 'done'
      ? `All ${String(state.outer)} rows are done.`
      : phase === 'gap'
        ? `Rows ${o} = ${String(state.ov)} are counted but not drawn.`
        : phase === 'start' || !state.ov
          ? 'No row yet.'
          : `${o} = ${String(state.ov)}: ${String(state.count)} of ${String(state.rowSize)} inner rounds so far.`;
  // the inner variable on this beat (Part 28 items 4, 8): its first value when a row starts, the
  // value tested on a cube beat, the value that fails the check on the "end" beat; "—" between rows
  const curRow = params.rows[Number(state.row)];
  const innerNow = innerValueAt(params, state);
  const vars: [string, string, boolean][] = [
    [o, phase === 'done' || !state.ov || phase === 'gap' ? '—' : String(state.ov), phase === 'row'],
    [v, innerNow, phase === 'cube' || phase === 'end'],
    ...Object.entries(args).map(([k, x]) => [k, x, false] as [string, string, boolean]),
  ];
  // the loop test of this beat ("j > 1 → 4 > 1 ✓"), from the code's own loop line
  const testLine = phase === 'row' ? params.lines?.outer : phase === 'cube' || phase === 'end' ? params.lines?.inner : undefined;
  const testCond = loopCondition(step.code?.content, testLine);
  const filled =
    testCond && curRow
      ? phase === 'row'
        ? fillCheck(testCond, { ...args, [o]: curRow.outer })
        : innerNow !== '—'
          ? rowCheck(params, curRow, innerNow)
          : null
      : null;
  const tested = filled && testCond ? `${testCond.replace(/\s*(<=|>=|==|!=|<|>)\s*/, ' $1 ')} → ${filled.text} ${filled.result ? '✓' : '✗'}` : null;
  const varsCard = (
    <div className="nested-vars">
      <div className="v24-vars__grid vt-grid">
        {vars.map(([name, value, hot]) => (
          <div key={name} className={`v24-var vt-tile${hot ? ' is-hot is-changed' : ''}`}>
            <span className="v24-var__name vt-tile__name">{name} <VariableMeaning name={name} /></span>
            <span className="v24-var__value vt-tile__value">{value}</span>
          </div>
        ))}
      </div>
      {tested && (
        <p className="vt-tested">
          <span className="sr-only">Tested now: </span>
          <code>{tested}</code>
        </p>
      )}
      <p className="v24-label">THIS ROW</p>
      <p className="v24-row">
        <MathText text={thisRow} />
      </p>
    </div>
  );

  return (
    <div className="v24-stage">
      <section className="v24-card" aria-label="Scene">
        <div className="v24-bubble">
          <span className="v24-bubble__icon" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
              <path d="M4 5h16v11H9l-5 4z" />
            </svg>
          </span>
          <p className="v24-bubble__say" aria-live="polite">
            <GuideText text={say} />
          </p>
          <AnimationControls frames={frames} compact />
        </div>
        <div className="v24-scene" data-beat={beat?.do}>
          {frames.locked && <p className="v25-lock" data-overflow-ok="">🔒 Answer the question first (the ? Question chip) to unlock Play.</p>}
          {v25 ? (
            <SceneFit resetKey={step.id} hasKey>
              <NestedRowsScene state={state} params={params as unknown as Record<string, unknown>} inlineKey={false} />
            </SceneFit>
          ) : (
            <NestedRowsScene state={state} params={params as unknown as Record<string, unknown>} />
          )}
          {v25 && (
            <div className="v24-key" data-zone="labels">
              <p className="v24-key__title">KEY <Help label="Key" text={helpText.features.key} /></p>
              {[...nestedRowsKey(o, v), ...(keyExtra ? [keyExtra] : [])].map((l) => (
                <p key={l} className="v24-key__line" data-overflow-ok="" title={l}>
                  <MathText text={l} />
                </p>
              ))}
            </div>
          )}
        </div>
        <div className="v24-tiles">
          <Tile label={`OUTER LOOP (${o})`} value={Number(state.outer ?? 0)} formula={answered ? summary?.outer : undefined} />
          <Tile label={`INNER LOOP (${v})`} value={Number(state.inner ?? 0)} formula={answered ? summary?.inner : undefined} />
          <Tile
            label="TOTAL"
            tone="total"
            value={Number(state.total ?? 0)}
            formula={answered ? summary?.total : undefined}
            hint={!answered ? 'guess first to see the formula' : undefined}
          />
        </div>
      </section>
      {v25 ? slot && createPortal(varsCard, slot) : (
        <div className="v24-under">
          {codePanel && (
            <section className="v24-code" aria-label="Code">
              <p className="v24-label">CODE</p>
              {codePanel}
            </section>
          )}
          <section className="v24-vars" aria-label="Variables">
            <p className="v24-label">VARIABLES</p>
            {varsCard}
          </section>
        </div>
      )}
    </div>
  );
}
