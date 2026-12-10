import { MathText } from './MathText';

export function ExtraBox({ lines, review = false, title }: { lines: string[]; review?: boolean; title?: string }) {
  return (
    <aside className={`extra-box${review ? ' is-review' : ''}`} aria-label={`${title ? `${title}: ` : ''}Explanation`}>
      {lines.map((line, i) => (
        <p key={i} className="extra-box__line">
          <MathText text={line} />
        </p>
      ))}
    </aside>
  );
}
