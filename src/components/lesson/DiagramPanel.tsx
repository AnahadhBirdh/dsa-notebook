import { useReviewMode } from '../../lib/reviewMode';
import type { Lesson, Step } from '../../types/lesson';
import { DiagramRenderer } from '../diagrams/DiagramRenderer';

/**
 * The diagram side of a step. A whole-Extra step (`extraOnly`) is treated like `filledByExtra`.
 * When `diagram.filledByExtra` is set, the drawn values are not in
 * the notes (they came from `extra`), so — like every Extra — they are labeled:
 *   - normal:      small "Diagram values added (Extra)" label under the diagram
 *   - Review mode: the panel is outlined and the label is prominent
 */
interface DiagramPanelProps {
  lesson: Lesson;
  step: Step;
}

export function DiagramPanel({ lesson, step }: DiagramPanelProps) {
  const review = useReviewMode();
  const extraOnly = step.extraOnly === true;
  const fromExtra = step.diagram.filledByExtra === true || extraOnly;

  return (
    <section
      className={`diagram-panel${fromExtra && review ? ' is-extra-review' : ''}`}
      aria-label="Diagram"
    >
      <DiagramRenderer lesson={lesson} step={step} />
      {fromExtra && (
        <p className={`diagram-extra-label${review ? ' is-review' : ''}`}>
          {extraOnly ? 'Extra step — not from class notes' : 'Diagram values added (Extra) — not from class notes'}
        </p>
      )}
    </section>
  );
}
