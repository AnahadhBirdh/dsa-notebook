import { useNavigate } from 'react-router';
import { MathText } from './MathText';

interface NavButtonsProps {
  /** Path of the previous / next step, or null at the start / end of the lesson. */
  prevPath: string | null;
  nextPath: string | null;
  /** Where "All lessons" goes on the last step (keeps ?review=1). */
  homePath: string;
  /** The next step's title: the button says "Next: {title}". */
  nextTitle?: string;
  /** The last step of a class: "Finish Class 6 ✓" (opens the lessons list). */
  finishLabel?: string;
}

/** Back (outline) and a wide dark "Next: {title}" with a green → (docs/UI_V2_2.md section 3); the
 * last step of a class: "Finish Class N ✓". Real <button>s; disabled (not hidden) at the ends of the lesson. */
export function NavButtons({ prevPath, nextPath, homePath, nextTitle, finishLabel }: NavButtonsProps) {
  const navigate = useNavigate();

  return (
    <div className="nav-buttons">
      <button
        type="button"
        className="nav-btn"
        disabled={prevPath === null}
        onClick={() => prevPath && navigate(prevPath)}
      >
        <span aria-hidden="true">←</span> Back
      </button>
      {nextPath !== null ? (
        <button type="button" className="nav-btn nav-btn--primary" onClick={() => navigate(nextPath)}>
          <span className="nav-btn__text">
            Next{nextTitle ? ': ' : ''}
            {nextTitle && <MathText text={nextTitle} />}
          </span>
          <span className="nav-btn__arrow" aria-hidden="true">
            →
          </span>
        </button>
      ) : (
        <button type="button" className="nav-btn nav-btn--primary is-finish" onClick={() => navigate(homePath)}>
          <span className="nav-btn__text">{finishLabel ?? 'All lessons'}</span>
          <span className="nav-btn__arrow" aria-hidden="true">
            ✓
          </span>
        </button>
      )}
    </div>
  );
}
