/** "Practice: written for this app, not from the class notes", in the Extra style (docs/PRACTICE.md). */
export function PracticeLabel() {
  return (
    <p className="extra-box__label pr-label">
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M8 4.5v4M8 11v.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      <span>Practice: written for this app, not from the class notes</span>
    </p>
  );
}
