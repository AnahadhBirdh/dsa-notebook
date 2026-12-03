import { useReviewMode } from '../../lib/reviewMode';
import type { Lesson, Step } from '../../types/lesson';
import { stepKey } from '../../user/model';
import { PredictGateContext, usePredict } from '../../user/predict';
import { DiagramRenderer } from '../diagrams/DiagramRenderer';
import { PredictBox } from './PredictBox';

/**
 * The diagram side of a step. A whole-Extra step (`extraOnly`) is treated like `filledByExtra`.
 * When `diagram.filledByExtra` is set, the drawn values are not in
 * the notes (they came from `extra`), so — like every Extra — they are labeled:
 *   - normal:      small "Diagram values added (Extra)" label under the diagram
 *   - Review mode: the panel is outlined and the label is prominent
 * A "guess first" step (`predict`) shows its question above the diagram; until it is answered,
 * the diagram's Play is locked and Extra answers stay hidden (PredictGateContext).
 */
interface DiagramPanelProps {
  lesson: Lesson;
  step: Step;
}

export function DiagramPanel({ lesson, step }: DiagramPanelProps) {
  const review = useReviewMode();
  const extraOnly = step.extraOnly === true;
  const fromExtra = step.diagram.filledByExtra === true || extraOnly;
  const predict = usePredict(stepKey(lesson.id, step.id), step.interaction);

  return (
    <section
      className={`diagram-panel${fromExtra && review ? ' is-extra-review' : ''}`}
      aria-label="Diagram"
    >
      <PredictBox state={predict} />
      <PredictGateContext.Provider value={{ locked: !predict.answered, answered: predict.answered }}>
        <DiagramRenderer key={predict.answered ? 'open' : 'locked'} lesson={lesson} step={step} />
      </PredictGateContext.Provider>
      {fromExtra && (
        <p className={`diagram-extra-label${review ? ' is-review' : ''}`}>
          {extraOnly ? 'Extra step — not from class notes' : 'Diagram values added (Extra) — not from class notes'}
        </p>
      )}
    </section>
  );
}
