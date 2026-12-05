// The v2.4 stage for a two-level loop (docs/UI_V2_4.md sections 3–4): the scene card (bubble bar
// on top with Play / Pause and ‹ beat ›, the full-width nested-rows scene, three counter tiles),
// then Code and Variables / This row side by side. The rows come from the step's own numbers: the
// loop simulator for loop-run, a real run of the code (Web Worker) for code-run "iterations".
// Guess first: Play stays locked and the tiles' formulas hidden until the guess.
import { useEffect, useMemo, useRef, useState } from 'react';
import { argStrings, buildCodeRun, DIAGRAM_RUNAWAY, usesRunAs, type RunLike } from '../../lib/codeRun';
import { rowsFromLoopRun, rowsFromTable, stepArgs } from '../../lib/nestedRows';
import { registerPlayer, unregisterPlayer, updatePlayer } from '../../lib/playerBus';
import { langOfTag } from '../../lang';
import { runJob } from '../../playground/runner';
import { runScene } from '../../scenes/engine';
import { nestedRowsScene, type NestedRowsParams } from '../../scenes/nested-rows/machine';
import type { CodeRunDiagram, LoopRunDiagram, LoopSummary, Step } from '../../types/lesson';
import { usePredictGate } from '../../user/predict';
import { SPEEDS, useFrames } from '../diagrams/animation/useFrames';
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
        <span className="v24-tile__value">{value}</span>
        {formula && (
          <span className="v24-tile__formula">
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

function NestedStageReady({ step, params }: { step: Step; params: NestedRowsParams }) {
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
  const codePanel = useLaneCode();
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
  const vars: [string, string, boolean][] = [
    [o, phase === 'done' || !state.ov || phase === 'gap' ? '—' : String(state.ov), phase === 'row'],
    [v, state.iv ? String(state.iv) : '—', phase === 'cube'],
    ...Object.entries(args).map(([k, x]) => [k, x, false] as [string, string, boolean]),
  ];
  const isExtraSummary = summary?.source !== 'notes';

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
          <div className="v24-bubble__controls">
            <button type="button" className="v24-play" onClick={frames.togglePlay} disabled={frames.locked} aria-label={frames.playing ? 'Pause' : 'Play'}>
              <span aria-hidden="true">{frames.playing ? '❚❚' : '▶'}</span>
              <span>{frames.playing ? 'Pause' : 'Play'}</span>
            </button>
            <div className="v24-beats" role="group" aria-label="Beats">
              <button type="button" onClick={frames.prev} disabled={frames.isFirst || frames.locked} aria-label="Back one beat">
                ‹
              </button>
              <span className="v24-beats__n" aria-label={`Beat ${frames.frame + 1} of ${frames.count}`}>
                {frames.frame + 1} / {frames.count}
              </span>
              <button type="button" onClick={frames.next} disabled={frames.isLast || frames.locked} aria-label="Next beat">
                ›
              </button>
            </div>
            <label className="v24-speed">
              <span className="sr-only">Speed</span>
              <select value={frames.speed} onChange={(e) => frames.setSpeed(Number(e.target.value) as (typeof SPEEDS)[number])}>
                {SPEEDS.map((s) => (
                  <option key={s} value={s}>
                    {s}×
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
        {frames.locked && <p className="v24-locked">🔒 Make your guess in the step panel (or press “Show answer”) to unlock Play.</p>}
        <div className="v24-scene" data-beat={beat?.do}>
          <NestedRowsScene state={state} params={params as unknown as Record<string, unknown>} />
        </div>
        <div className="v24-tiles">
          <Tile label={`OUTER LOOP (${o})`} value={Number(state.outer ?? 0)} formula={answered ? summary?.outer : undefined} />
          <Tile label={`INNER LOOP (${v})`} value={Number(state.inner ?? 0)} formula={answered ? summary?.inner : undefined} />
          <Tile
            label="TOTAL"
            tone="total"
            value={Number(state.total ?? 0)}
            formula={answered ? summary?.total : undefined}
            hint={!answered ? 'guess first to see the formula' : summary && isExtraSummary ? 'formulas: Extra, not from class notes' : undefined}
          />
        </div>
      </section>
      <div className="v24-under">
        {codePanel && (
          <section className="v24-code" aria-label="Code">
            <p className="v24-label">CODE</p>
            {codePanel}
          </section>
        )}
        <section className="v24-vars" aria-label="Variables">
          <p className="v24-label">VARIABLES</p>
          <div className="v24-vars__grid">
            {vars.map(([name, value, hot]) => (
              <div key={name} className={`v24-var${hot ? ' is-hot' : ''}`}>
                <span className="v24-var__name">{name}</span>
                <span className="v24-var__value">{value}</span>
              </div>
            ))}
          </div>
          <p className="v24-label">THIS ROW</p>
          <p className="v24-row">
            <MathText text={thisRow} />
          </p>
        </section>
      </div>
    </div>
  );
}
