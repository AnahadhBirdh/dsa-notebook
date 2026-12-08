// The live state panel in the step column (docs/UI_V2.md section 5). The step's diagram supplies
// the rows (lib/statePanel.ts); with nothing supplied the panel is not shown.
import { useStatePanelData } from '../../lib/statePanel';
import { VariableMeaning } from './LessonContext';
import { MathText } from './MathText';

export function StatePanel({ className = '' }: { className?: string }) {
  const data = useStatePanelData();
  if (!data || data.rows.length === 0) return null;
  return (
    <section className={`state-panel ${className}`} aria-label={data.title}>
      <div className="state-panel__head">
        <h2 className="state-panel__title">{data.title}</h2>
        {data.context && (
          <span className="state-panel__context">
            <MathText text={data.context} />
          </span>
        )}
      </div>
      <ul className="state-panel__rows">
        {data.rows.map((r) => {
          const inner = (
            <>
              <span className="state-panel__label">
                <MathText text={r.label} />
              </span>
              <span className="state-panel__value">
                <MathText text={r.value} />
              </span>
              {r.changed && <span className="state-panel__changed">changed</span>}
              {r.pill && <span className={`state-pill is-${r.pill.tone}`}>{r.pill.text}</span>}
            </>
          );
          return (
            <li key={r.key}>
              {r.onPick ? (
                <button type="button" className={`state-panel__row${r.current ? ' is-current' : ''}`} aria-pressed={r.current === true} onClick={r.onPick}>
                  {inner}
                </button>
              ) : (
                <div className={`state-panel__row${r.current ? ' is-current' : ''}${r.changed ? ' is-changed' : ''}`}>{inner}</div>
              )}
              <VariableMeaning name={r.label} />
            </li>
          );
        })}
      </ul>
      {data.hint && <p className="state-panel__hint">{data.hint}</p>}
    </section>
  );
}
