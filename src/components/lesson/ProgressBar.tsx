interface ProgressBarProps {
  seen: number;
  total: number;
  completed: boolean;
}

/** "8 of 22 steps seen" with a bar. Text + bar, so color is never the only signal. */
export function ProgressBar({ seen, total, completed }: ProgressBarProps) {
  const percent = total === 0 ? 0 : Math.round((seen / total) * 100);
  const text = `${seen} of ${total} steps seen`;

  return (
    <div className="progress">
      <div
        className="progress__track"
        role="progressbar"
        aria-label="Lesson progress"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={seen}
        aria-valuetext={completed ? `${text}, lesson complete` : text}
      >
        <div className={`progress__fill${completed ? ' is-complete' : ''}`} style={{ width: `${percent}%` }} />
      </div>
      <span className="progress__text">
        {text}
        {completed && (
          <span className="progress__done">
            <span aria-hidden="true">✓</span> Completed
          </span>
        )}
      </span>
    </div>
  );
}
