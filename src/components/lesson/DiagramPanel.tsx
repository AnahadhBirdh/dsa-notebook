import { useReviewMode } from '../../lib/reviewMode';
import { useSettings } from '../../lib/settings/settingsContext';
import type { Lesson, Step } from '../../types/lesson';
import { DiagramRenderer } from '../diagrams/DiagramRenderer';

/**
 * The diagram side of a step. A whole-Extra step (`extraOnly`) is treated like `filledByExtra`.
 * When `diagram.filledByExtra` is set, the drawn values are not in
 * the notes (they came from `extra`), so — like every Extra — they are labeled:
 *   - normal:      small "Diagram values added (Extra)" label under the diagram
 *   - Review mode: the panel is outlined and the label is prominent
 *   - Notes only:  the diagram is hidden (it is Extra content) and a note says why
 */
interface DiagramPanelProps {
  lesson: Lesson;
  step: Step;
  /** Whole-Extra step while Notes only is on. */
  hidden?: boolean;
}

export function DiagramPanel({ lesson, step, hidden = false }: DiagramPanelProps) {
  const { notesOnly } = useSettings();
  const review = useReviewMode();
  const extraOnly = step.extraOnly === true;
  const fromExtra = step.diagram.filledByExtra === true || extraOnly;

  return (
    <section
      className={`diagram-panel${fromExtra && review ? ' is-extra-review' : ''}`}
      aria-label="Diagram"
    >
      {hidden || (fromExtra && notesOnly) ? (
        <div className="diagram-hidden">
          <p>
            <strong>Diagram hidden in Notes only mode.</strong>
          </p>
          <p>
            {extraOnly
              ? 'This whole step is Extra; it is not in the class notes.'
              : 'Its values were added for explanation (Extra); they are not in the class notes.'}
          </p>
        </div>
      ) : (
        <>
          <DiagramRenderer lesson={lesson} step={step} />
          {fromExtra && (
            <p className={`diagram-extra-label${review ? ' is-review' : ''}`}>
              {extraOnly ? 'Extra step — not from class notes' : 'Diagram values added (Extra) — not from class notes'}
            </p>
          )}
        </>
      )}
    </section>
  );
}
