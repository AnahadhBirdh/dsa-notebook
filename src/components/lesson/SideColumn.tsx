// The side column of a step with code (docs/UI_V2_5.md section 1): the Code card above the
// Variables card. Each scrolls inside itself; neither ever pushes the page.
//   Code       "CODE" and "Class 4, page 9 · C++"; lines wrap with a hanging indent (no sideways
//              scroll); the active line is highlighted; "Try it: edit & run →" at the bottom.
//   Variables  one tile per variable (the changed one flashes, its old value struck through), the
//              "tested now" line, arrays as a row of cells with indexes; a scene can add its own
//              tiles and "This row" (NestedStage, through the slot).
import helpText from '../../data/help-text.json';
import { Help } from '../layout/Help';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useCodeHighlight } from '../../lib/codeHighlight';
import { usePlayerState } from '../../lib/playerBus';
import { runnableCode } from '../../lib/runnableCode';
import { useStatePanelData } from '../../lib/statePanel';
import { languageName, shortTested, testMark, VARS_SLOT } from '../../lib/v25';
import type { VariableRow } from '../../lib/variables';
import type { Step } from '../../types/lesson';
import { CodeBlock } from './CodeBlock';
import { VariableMeaning } from './LessonContext';
import { StatePanel } from './StatePanel';
import { ArrayCells } from './VariablesPanel';

interface Props {
  step: Step;
  input?: ReactNode;
  classNumber: number;
  playgroundPath: string;
}

export function SideColumn({ step, input, classNumber, playgroundPath }: Props) {
  const { line } = useCodeHighlight();
  const running = usePlayerState()?.playing === true;
  const code = step.code;
  if (!code) return null;
  const run = runnableCode(step);
  const meta = `${code.source ?? `Class ${classNumber}, page ${step.source.page}`} · ${languageName(code.language)}`;
  return (
    <>
      <section className="v25-card v25-code" aria-label="Code">
        <header className="v25-card__head">
          <span className="v25-card__title">CODE</span>
          <span className="v25-card__meta" data-overflow-ok="" title={meta}>{meta}</span>
        </header>
        <div className="v25-card__body">
          <CodeBlock code={code} highlightLine={line} running={running} wrap />
        </div>
        {run.kind !== 'template' && (
          <footer className="v25-card__foot">
            {run.kind === 'coming-soon' ? (
              <span className="v25-try is-soon">Try it: coming soon (the playground doesn&apos;t run {run.reason} yet)</span>
            ) : (
              <Link to={playgroundPath} className="v25-try">
                Try it: edit &amp; run <span aria-hidden="true">→</span>
              </Link>
            )}
          </footer>
        )}
      </section>
      <VarsCard input={input} />
    </>
  );
}

/** The Variables card (lessons and the Playground): the code's variables as tiles, else the scene's
 * live values, plus what a scene puts in the slot (nested rows: its tiles and "This row"). */
export function VarsCard({ input, empty = 'The values show here while the code runs.' }: { input?: ReactNode; empty?: string }) {
  const { variables } = useCodeHighlight();
  const running = usePlayerState()?.playing === true;
  const state = useStatePanelData();
  const rows = variables && variables.length > 0 ? variables : null;
  const hasState = !rows && state !== null && state.rows.length > 0;
  return (
    <section className="v25-card v25-vars" aria-label="Variables">
      <header className="v25-card__head">
        <span className="v25-card__title">VARIABLES</span> <Help label="Variables" text={helpText.features.variables} />
        <span className="v25-card__meta">{running ? 'live' : ''}</span>
      </header>
      <div className="v25-card__body v25-vars__body">
        {input}
        {rows && <VarTiles rows={rows} />}
        {hasState && <StatePanel className="is-side" />}
        <div id={VARS_SLOT} className="v25-vars__slot" />
        {!rows && !hasState && <p className="v25-vars__empty">{empty}</p>}
      </div>
    </section>
  );
}

/** The Variables as tiles, the tested expression as one line, arrays as cells. */
export function VarTiles({ rows }: { rows: VariableRow[] }) {
  const scalars = rows.filter((r) => !r.array && !r.tested);
  const arrays = rows.filter((r) => r.array);
  const tested = rows.filter((r) => r.tested && !r.array);
  return (
    <div className="vt">
      {/* Part 30: arrays first (their cells and pointers are the picture), then the plain values */}
      {arrays.map((r) => (
        <div key={r.name} className="vt-array">
          <span className="vt-tile__name">{r.name} <VariableMeaning name={r.name} /></span>
          {r.array && <ArrayCells name={r.name} array={r.array} />}
        </div>
      ))}
      {scalars.length > 0 && (
        <div className="vt-grid">
          {scalars.map((r) => (
            <div key={r.name} className={`vt-tile${r.changed ? ' is-changed' : ''}${r.value === null ? ' is-unset' : ''}`}>
              <span className="vt-tile__name">{r.name} <VariableMeaning name={r.name} /></span>
              <span className="vt-tile__row">
                {r.old !== null && r.changed && (
                  <s className="vt-tile__old">
                    <span className="sr-only">was </span>
                    {r.old}
                  </s>
                )}
                <span key={`${r.name}-${r.value ?? ''}`} className={`vt-tile__value${r.changed ? ' flash' : ''}`}>
                  {r.value ?? '—'}
                </span>
              </span>
            </div>
          ))}
        </div>
      )}
      {tested.map((r) => (
        <p key={r.name} className="vt-tested">
          <span className="sr-only">Tested now: </span>
          <code>
            {r.name} → {shortTested(r.value) ?? '—'}
            {testMark(shortTested(r.value))}
          </code>
        </p>
      ))}
    </div>
  );
}

/** Steps without code: the scene's live values (the tray's cases, the memory zones …) in a small
 * card above the docked notebook; nothing when the scene has none. */
export function SideLive() {
  const state = useStatePanelData();
  if (!state || state.rows.length === 0) return null;
  return (
    <section className="v25-card v25-live" aria-label={state.title}>
      <div className="v25-card__body v25-vars__body">
        <StatePanel className="is-side" />
      </div>
    </section>
  );
}
