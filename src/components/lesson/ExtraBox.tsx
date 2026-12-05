import { MathText } from './MathText';

/** The "Extra — not from class notes" label, shared by the Extra box and whole-Extra steps. */
export function ExtraLabel({ title }: { title?: string }) {
  return (
    <p className="extra-box__label">
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M8 4.5v4M8 11v.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      <span>{title ? `${title} · ` : ''}Extra — not from class notes</span>
    </p>
  );
}

/**
 * Content that is NOT from the class notes. Always shown inside this labeled box so it can
 * never be confused with the mentor's notes (CLAUDE.md rule 4). In Review mode it also gets a
 * strong outline.
 */
export function ExtraBox({ lines, review = false, title }: { lines: string[]; review?: boolean; title?: string }) {
  return (
    <aside className={`extra-box${review ? ' is-review' : ''}`} aria-label={`${title ? `${title}: ` : ''}Extra, not from class notes`}>
      <ExtraLabel title={title} />
      {lines.map((line, i) => (
        <p key={i} className="extra-box__line">
          <MathText text={line} />
        </p>
      ))}
    </aside>
  );
}
