import { useReviewMode } from '../../lib/reviewMode';
import type { Lesson, Step } from '../../types/lesson';
import { stepKey } from '../../user/model';
import { PredictGateContext, usePredict } from '../../user/predict';
import { DiagramRenderer } from '../diagrams/DiagramRenderer';
import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useSlot } from '../../lib/useSlot';
import { learnStep } from '../../lib/learn';
import { useLearnMode } from '../../lib/learnMode';
import { SceneView } from '../scenes/SceneView';
import { usesNestedRows } from '../../lib/nestedRows';
import { NestedStage } from './NestedStage';
import { MathText } from './MathText';
import { SceneFit } from '../diagrams/animation/SceneFit';
import { useV25Page } from '../../lib/v25';

/**
 * The diagram side of a step. A whole-Extra step (`extraOnly`) is treated like `filledByExtra`.
 * When `diagram.filledByExtra` is set, the drawn values are not in
 * the notes (they came from `extra`), so — like every Extra — they are labeled:
 *   - normal:      small "Diagram values added (Extra)" label under the diagram
 *   - Review mode: the panel is outlined and the label is prominent
 * A "guess first" step (`predict`): the question pops up over the scene (UI v2.5, QuestionPopup);
 * until it is answered, the diagram's Play is locked and Extra answers stay hidden (PredictGateContext).
 */
/** Diagram types without frames (no AnimatedDiagram): they get the scene card here. */
const STATIC_TYPES = new Set(['agenda', 'io-box', 'module-map', 'poll', 'syllabus', 'timeline', 'algo-race']);

interface DiagramPanelProps {
  lesson: Lesson;
  step: Step;
}

export function DiagramPanel({ lesson, step }: DiagramPanelProps) {
  const review = useReviewMode();
  const v25 = useV25Page();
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
  // UI v2.4: a two-level loop is the nested-rows scene (UI v2.5: no Table view)
  const nested = usesNestedRows(step.diagram);
  // UI v2: the switch sits at the right of the stage card's head (LessonPage's slot), if there is one
  const slot = useSlot('stage-switch-slot');
  // UI v2.5: the Extra label sits in the title row (it never takes a row from the scene)
  const extraSlot = useSlot('v25-extra-slot');
  const inSlot = (node: ReactNode) => (slot ? createPortal(node, slot) : node);

  return (
    <section
      className={`diagram-panel${fromExtra && review ? ' is-extra-review' : ''}`}
      aria-label="Diagram"
    >
      {!nested && scene && inSlot(
        <div className="view-switch" role="group" aria-label="View">
          <button type="button" className={`view-switch__btn${view === 'scene' ? ' is-on' : ''}`} aria-pressed={view === 'scene'} onClick={() => setView('scene')}>
            See it
          </button>
          <button type="button" className={`view-switch__btn${view === 'notes' ? ' is-on' : ''}`} aria-pressed={view === 'notes'} onClick={() => setView('notes')}>
            Notes view
          </button>
        </div>,
      )}
      <PredictGateContext.Provider value={{ locked: !predict.answered, answered: predict.answered }}>
        {nested ? (
          <NestedStage key={`${lesson.id}/${step.id}`} step={step} />
        ) : !nested && showScene ? (
          <SceneView key={`${lesson.id}/${step.id}`} scene={scene} storeKey={`${lesson.id}/${step.id}`} />
        ) : (
          STATIC_TYPES.has(step.diagram.type) || (step.diagram.type === 'card-sort' && step.diagram.interactive === true) ? (
            // UI v2.4: a diagram without frames sits in the same scene card (no bubble bar: it has no narration)
            <div className="v24-anim is-static">
              <section className="v24-card" aria-label="Scene">
                {/* UI v2.5: the bubble bar shows the step's intro (no Play: nothing moves) */}
                {step.intro && (
                  <div className="v24-bar is-static">
                    <div className="bubble guide narration">
                      <div className="bubble__head">
                        <span className="bubble__icon" aria-hidden="true">
                          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" strokeWidth="2.4">
                            <path d="M4 5h16v11H9l-5 4z" />
                          </svg>
                        </span>
                      </div>
                      <p className="narration__line">
                        <MathText text={step.intro} />
                      </p>
                    </div>
                  </div>
                )}
                <div className="anim__stage v24-scene">
                  {v25 ? (
                    <SceneFit resetKey={step.id} hasKey={false}>
                      <DiagramRenderer key={predict.answered ? 'open' : 'locked'} lesson={lesson} step={step} />
                    </SceneFit>
                  ) : (
                    <DiagramRenderer key={predict.answered ? 'open' : 'locked'} lesson={lesson} step={step} />
                  )}
                </div>
              </section>
            </div>
          ) : (
            <DiagramRenderer key={predict.answered ? 'open' : 'locked'} lesson={lesson} step={step} />
          )
        )}
      </PredictGateContext.Provider>
      {fromExtra &&
        (v25 && extraSlot
          ? createPortal(<p className={`diagram-extra-label is-chip${review ? ' is-review' : ''}`}>{extraOnly ? 'Extra step — not from class notes' : 'Diagram values added (Extra)'}</p>, extraSlot)
          : (
            <p className={`diagram-extra-label${review ? ' is-review' : ''}`}>
              {extraOnly ? 'Extra step — not from class notes' : 'Diagram values added (Extra) — not from class notes'}
            </p>
          ))}
    </section>
  );
}
