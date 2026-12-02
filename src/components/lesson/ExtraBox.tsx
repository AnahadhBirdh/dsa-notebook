import { MathText } from './MathText';

/** The "Extra — not from class notes" label, shared by the Extra box and whole-Extra steps. */
export function ExtraLabel() {
  return (
    <p className="extra-box__label">
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M8 4.5v4M8 11v.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      Extra — not from class notes
    </p>
  );
}

/**
 * Content that is NOT from the class notes. Always shown inside this labeled box so it can
 * never be confused with the mentor's notes (CLAUDE.md rule 4). Hidden in Notes only mode
 * by the parent. In Review mode it also gets a strong outline.
 */
export function ExtraBox({ lines, review = false }: { lines: string[]; review?: boolean }) {
  return (
    <aside className={`extra-box${review ? ' is-review' : ''}`} aria-label="Extra, not from class notes">
      <ExtraLabel />
      {lines.map((line, i) => (
        <p key={i} className="extra-box__line">
          <MathText text={line} />
        </p>
      ))}
    </aside>
  );
}
