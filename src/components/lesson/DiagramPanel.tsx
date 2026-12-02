import { useReviewMode } from '../../lib/reviewMode';
import { useSettings } from '../../lib/settings/settingsContext';
import type { Lesson, Step } from '../../types/lesson';
import { DiagramRenderer } from '../diagrams/DiagramRenderer';

/**
 * The diagram side of a step. When `diagram.filledByExtra` is set, the drawn values are not in
 * the notes (they came from `extra`), so — like every Extra — they are labeled:
 *   - normal:      small "Diagram values added (Extra)" label under the diagram
 *   - Review mode: the panel is outlined and the label is prominent
 *   - Notes only:  the diagram is hidden (it is Extra content) and a note says why
 */
export function DiagramPanel({ lesson, step }: { lesson: Lesson; step: Step }) {
  const { notesOnly } = useSettings();
  const review = useReviewMode();
  const fromExtra = step.diagram.filledByExtra === true;

  return (
    <section
      className={`diagram-panel${fromExtra && review ? ' is-extra-review' : ''}`}
      aria-label="Diagram"
    >
      {fromExtra && notesOnly ? (
        <div className="diagram-hidden">
          <p>
            <strong>Diagram hidden in Notes only mode.</strong>
          </p>
          <p>Its values were added for explanation (Extra); they are not in the class notes.</p>
        </div>
      ) : (
        <>
          <DiagramRenderer lesson={lesson} step={step} />
          {fromExtra && (
            <p className={`diagram-extra-label${review ? ' is-review' : ''}`}>
              Diagram values added (Extra) — not from class notes
            </p>
          )}
        </>
      )}
    </section>
  );
}
