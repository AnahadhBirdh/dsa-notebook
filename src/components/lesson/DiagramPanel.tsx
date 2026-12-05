import { useReviewMode } from '../../lib/reviewMode';
import type { Lesson, Step } from '../../types/lesson';
import { stepKey } from '../../user/model';
import { PredictGateContext, usePredict } from '../../user/predict';
import { DiagramRenderer } from '../diagrams/DiagramRenderer';
import { PredictBox } from './PredictBox';
import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useSlot } from '../../lib/useSlot';
import { learnStep } from '../../lib/learn';
import { useLearnMode } from '../../lib/learnMode';
import { SceneView } from '../scenes/SceneView';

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
  // Learn mode (docs/LEARN_MODE.md): a step with a scene opens on See it (Learn) or Notes view (Revise)
  const mode = useLearnMode();
  const scene = learnStep(lesson.id, step.id)?.scene ?? null;
  // the reader's own pick holds for this step and mode; a new step or mode opens on the default
  const viewKey = `${mode}:${lesson.id}/${step.id}`;
  const [picked, setPicked] = useState<{ key: string; view: 'scene' | 'notes' } | null>(null);
  const view = picked?.key === viewKey ? picked.view : mode === 'learn' ? 'scene' : 'notes';
  const setView = (v: 'scene' | 'notes') => setPicked({ key: viewKey, view: v });
  const showScene = scene !== null && view === 'scene';
  // UI v2: the switch sits at the right of the stage card's head (LessonPage's slot), if there is one
  const slot = useSlot('stage-switch-slot');
  const inSlot = (node: ReactNode) => (slot ? createPortal(node, slot) : node);

  return (
    <section
      className={`diagram-panel${fromExtra && review ? ' is-extra-review' : ''}`}
      aria-label="Diagram"
    >
      {scene && inSlot(
        <div className="view-switch" role="group" aria-label="View">
          <button type="button" className={`view-switch__btn${view === 'scene' ? ' is-on' : ''}`} aria-pressed={view === 'scene'} onClick={() => setView('scene')}>
            See it
          </button>
          <button type="button" className={`view-switch__btn${view === 'notes' ? ' is-on' : ''}`} aria-pressed={view === 'notes'} onClick={() => setView('notes')}>
            Notes view
          </button>
        </div>,
      )}
      <PredictBox state={predict} />
      <PredictGateContext.Provider value={{ locked: !predict.answered, answered: predict.answered }}>
        {showScene ? (
          <SceneView key={`${lesson.id}/${step.id}`} scene={scene} storeKey={`${lesson.id}/${step.id}`} />
        ) : (
          <DiagramRenderer key={predict.answered ? 'open' : 'locked'} lesson={lesson} step={step} />
        )}
      </PredictGateContext.Provider>
      {fromExtra && (
        <p className={`diagram-extra-label${review ? ' is-review' : ''}`}>
          {extraOnly ? 'Extra step — not from class notes' : 'Diagram values added (Extra) — not from class notes'}
        </p>
      )}
    </section>
  );
}
