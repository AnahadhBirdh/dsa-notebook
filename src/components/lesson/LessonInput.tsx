import { VariableMeaning } from './LessonContext';
import { useId } from 'react';
import type { ExperimentResult } from '../../lib/lessonExperiment';
import type { Step } from '../../types/lesson';

export interface LessonTrial {
  n: number;
  m?: number;
  step: Step;
  result: ExperimentResult;
}

export function LessonInput({ step, original, baseline, trial, history, onChange, onReset }: {
  step: Step;
  original: number;
  baseline: ExperimentResult;
  trial?: LessonTrial;
  history: LessonTrial[];
  onChange: (n: number, m?: number) => void;
  onReset: () => void;
}) {
  const id = useId();
  const [min, max] = step.nRange ?? [original, original];
  const n = trial?.n ?? original;
  const m = trial?.m ?? (step.diagram.type === 'loop-run' ? step.diagram.m : undefined);
  const constant = step.nRole === 'unused' || step.nRole === 'value';
  const space = baseline.unit === 'bytes';
  const result = (row: ExperimentResult) => row.message ?? [
    row.result, row.count === null ? undefined : `${row.count} ${row.unit === 'bytes' ? 'B' : row.unit}`,
  ].filter(Boolean).join(' · ');
  const bounds = step.diagram.type === 'loop-run'
    ? step.diagram.loops.flatMap((loop) => [loop.bound, loop.body?.bound]).filter((bound): bound is number => typeof bound === 'number')
    : [];
  const update = (value: number) => onChange(Math.min(max, Math.max(min, value)), m);

  return (
    <section className="lesson-input" aria-label="Try an input" data-guide="input">
      <label htmlFor={id}><strong>N = {n}</strong>{constant && (space ? ' · doesn’t change the space' : ' · not used by this code')}</label> <VariableMeaning name="N" />
      <form className="lesson-input__controls" onSubmit={(event) => {
        event.preventDefault();
        const value = new FormData(event.currentTarget).get('n');
        if (typeof value === 'string' && value !== '' && Number.isInteger(Number(value))) update(Number(value));
      }}>
        {step.nRole !== 'number' && <button type="button" aria-label="Decrease N" disabled={n <= min} onClick={() => update(n - 1)}>−</button>}
        <input key={n} id={id} aria-label="N" type="number" name="n" min={min} max={max} defaultValue={n} required />
        {step.nRole !== 'number' && <button type="button" aria-label="Increase N" disabled={n >= max} onClick={() => update(n + 1)}>+</button>}
        <button type="submit">Run</button>
      </form>
      {m !== undefined && (
        <div className="lesson-input__controls" role="group" aria-label="M">
          <span>M</span> <button type="button" aria-label="Decrease M" disabled={m <= min} onClick={() => onChange(n, m - 1)}>−</button>
          <output>{m}</output>
          <button type="button" aria-label="Increase M" disabled={m >= max} onClick={() => onChange(n, m + 1)}>+</button>
        </div>
      )}
      {constant && baseline.count !== null && (
        <p>{bounds.length ? `The loops use fixed bounds (${bounds.join(' and ')}).` : `N leaves the amount of ${space ? 'space' : 'work'} unchanged.`} Change N and watch the total stay at {result(baseline)}.</p>
      )}
      {trial && <button type="button" className="lesson-input__reset" onClick={onReset}>Reset to the notes’ N</button>}
      <div aria-live="polite">
        {constant && trial && n !== original && trial.result.count !== null && trial.result.count === baseline.count && (
          <p>N changed, the work didn’t → {space ? 'O(1) space' : 'constant time, O(1)'}.</p>
        )}
        <table>
          <caption>N → {space ? 'bytes' : step.nRole === 'number' ? 'result · iterations' : baseline.unit}</caption>
          <tbody>
            {history.map((row, i) => (
              <tr key={`${row.n}/${row.m ?? ''}`} className={i === 0 ? 'is-latest' : undefined}>
                <th scope="row">{row.n}{row.m === undefined ? '' : ` · M = ${row.m}`}</th>
                <td>{result(row.result) || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
