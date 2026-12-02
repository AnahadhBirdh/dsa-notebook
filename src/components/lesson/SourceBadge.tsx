import type { StepSource } from '../../types/lesson';

interface SourceBadgeProps {
  classNumber: number;
  source: StepSource;
}

/** Where this step comes from in the original notes, e.g. "Class 0 · page 2", so it can be checked. */
export function SourceBadge({ classNumber, source }: SourceBadgeProps) {
  return (
    <div className="source-badge">
      <span className="source-badge__label">
        <span className="sr-only">Source: </span>
        Class {classNumber} · page {source.page}
      </span>
      {source.note && <span className="source-badge__note">{source.note}</span>}
    </div>
  );
}
