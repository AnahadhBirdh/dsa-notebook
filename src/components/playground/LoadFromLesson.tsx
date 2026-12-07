// "Load code from a lesson ▾" (docs/PAGES_V2_5.md section 1): every step with code, grouped by
// class; picking one opens an editable copy of it (#/playground/:lesson/:step).
import { Link } from 'react-router';
import { loadLessons } from '../../lib/loadLessons';
import { flattenSteps } from '../../lib/steps';

export function LoadFromLesson() {
  const { lessons } = loadLessons();
  return (
    <details className="pg2-load">
      <summary className="pg2-btn">Load code from a lesson ▾</summary>
      <div className="pg2-load__menu" role="menu" aria-label="Steps with code">
        {lessons.map((l) => {
          const steps = flattenSteps(l).filter((f) => f.step.code);
          if (!steps.length) return null;
          return (
            <div key={l.id} className="pg2-load__group">
              <p className="pg2-load__class">Class {l.classNumber}</p>
              {steps.map((f) => (
                <Link key={f.step.id} role="menuitem" className="pg2-load__item" to={`/playground/${l.id}/${f.number}`}>
                  <span className="pg2-load__n">step {f.number}</span> {f.step.title}
                </Link>
              ))}
            </div>
          );
        })}
      </div>
    </details>
  );
}
