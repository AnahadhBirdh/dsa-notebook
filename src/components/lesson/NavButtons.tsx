import { useNavigate } from 'react-router';
import { MathText } from './MathText';

interface NavButtonsProps {
  /** Path of the previous / next step, or null at the start / end of the lesson. */
  prevPath: string | null;
  nextPath: string | null;
  /** Where "All lessons" goes on the last step (keeps ?review=1). */
  homePath: string;
  /** The next step's title: the green button says "Next: {title} →". */
  nextTitle?: string;
}

/** Back (outline) and a wide green "Next: {title} →" (docs/UI_V2.md section 5). Real <button>s; disabled (not hidden) at the ends of the lesson. */
export function NavButtons({ prevPath, nextPath, homePath, nextTitle }: NavButtonsProps) {
  const navigate = useNavigate();

  return (
    <div className="nav-buttons">
      <button
        type="button"
        className="nav-btn"
        disabled={prevPath === null}
        onClick={() => prevPath && navigate(prevPath)}
      >
        Back
      </button>
      {nextPath !== null ? (
        <button type="button" className="nav-btn nav-btn--primary" onClick={() => navigate(nextPath)}>
          <span className="nav-btn__text">
            Next{nextTitle ? ': ' : ''}
            {nextTitle && <MathText text={nextTitle} />}
          </span>{' '}
          <span aria-hidden="true">→</span>
        </button>
      ) : (
        <button type="button" className="nav-btn nav-btn--primary" onClick={() => navigate(homePath)}>
          All lessons
        </button>
      )}
    </div>
  );
}
