import type { StepSource } from '../../types/lesson';

interface SourceBadgeProps {
  classNumber: number;
  source: StepSource;
  /** Review mode: larger, stronger badge. */
  prominent?: boolean;
}

/** Where this step comes from in the original notes, e.g. "Class 0 · page 2", so it can be checked. */
export function SourceBadge({ classNumber, source, prominent = false }: SourceBadgeProps) {
  return (
    <div className={`source-badge${prominent ? ' is-prominent' : ''}`}>
      <span className="source-badge__label">
        <span className={prominent ? undefined : 'sr-only'}>Source: </span>
        Class {classNumber} · page {source.page}
      </span>
      {source.note && prominent && <span className="source-badge__note">{source.note}</span>}
    </div>
  );
}
