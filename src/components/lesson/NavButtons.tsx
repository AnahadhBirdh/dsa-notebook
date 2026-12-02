import { useNavigate } from 'react-router';

interface NavButtonsProps {
  /** Path of the previous / next step, or null at the start / end of the lesson. */
  prevPath: string | null;
  nextPath: string | null;
}

/** Back / Next buttons. Real <button>s; disabled (not hidden) at the ends of the lesson. */
export function NavButtons({ prevPath, nextPath }: NavButtonsProps) {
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
          Next <span aria-hidden="true">→</span>
        </button>
      ) : (
        <button type="button" className="nav-btn nav-btn--primary" onClick={() => navigate('/')}>
          All lessons
        </button>
      )}
    </div>
  );
}
