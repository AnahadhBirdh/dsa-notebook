// The footer nav under the stage (docs/UI_V2_5.md section 1): ← Back, the progress dots with
// "Step 11 / 15", and a wide dark Next ("NEXT" and the next step's title, green arrow). The last
// step of a class: "Finish Class N ✓". Real buttons, disabled (not hidden) at the ends.
import { useNavigate } from 'react-router';
import { MathText } from './MathText';

interface Props {
  prevPath: string | null;
  nextPath: string | null;
  homePath: string;
  nextTitle?: string;
  stepNumber: number;
  stepCount: number;
  /** Seen steps (1-based numbers) for the green dots. */
  seen: (n: number) => boolean;
  classNumber: number;
}

export function StepFooter({ prevPath, nextPath, homePath, nextTitle, stepNumber, stepCount, seen, classNumber }: Props) {
  const navigate = useNavigate();
  return (
    <nav className="v25-foot" aria-label="Steps">
      <button type="button" className="v25-back" disabled={prevPath === null} onClick={() => prevPath && navigate(prevPath)}>
        <span aria-hidden="true">←</span> Back
      </button>
      <div className="v25-dots">
        <span className="v25-dots__row" aria-hidden="true" data-overflow-ok="">
          {Array.from({ length: stepCount }, (_, k) => (
            <span key={k} className={`v25-dot${k + 1 === stepNumber ? ' is-current' : seen(k + 1) ? ' is-done' : ''}`} />
          ))}
        </span>
        <span className="v25-dots__label">
          Step {stepNumber} / {stepCount}
        </span>
      </div>
      {nextPath !== null ? (
        <button type="button" className="v25-next" onClick={() => navigate(nextPath)}>
          <span className="v25-next__text">
            <span className="v25-next__label">Next</span>
            {nextTitle && (
              <span className="v25-next__title" data-overflow-ok="" title={nextTitle}>
                <span className="sr-only">: </span>
                <MathText text={nextTitle} />
              </span>
            )}
          </span>
          <span className="v25-next__arrow" aria-hidden="true">
            →
          </span>
        </button>
      ) : (
        <button type="button" className="v25-next is-finish" onClick={() => navigate(homePath)}>
          <span className="v25-next__text">
            <span className="v25-next__label">Done</span>
            <span className="v25-next__title">Finish Class {classNumber}</span>
          </span>
          <span className="v25-next__arrow" aria-hidden="true">
            ✓
          </span>
        </button>
      )}
    </nav>
  );
}
