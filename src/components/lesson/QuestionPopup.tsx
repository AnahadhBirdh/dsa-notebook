// The question pop-up (docs/UI_V2_5.md section 3): a step with an unanswered "Guess first" question
// opens with the question over the scene (the scene dimmed behind it; the animation waits).
//   before a pick   the option cards, "Show me the answer" (counts as a guess), Watch it run ▶
//   after a pick    the verdict ("Right! …" green, or "The answer is B: …" purple), the right option
//                   "✓ Answer", the pick "✗ Your pick", the Why points (Extra), Close, Watch it run ▶
// Esc or ✕ closes it. A step change closes it,
// and an answered step does not pop up again. It is a dialog: focus moves into it and back.
// UI v3 (docs/UI_V3.md): `inline` draws the same card on the page, between "Read and understand"
// and "Watch it run" ("Guess first"): no pop-up, no ✕, no focus trap; Watch it run ▶ scrolls to the
// animation and plays it.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { popupBox } from '../../lib/v25';
import { playPlayer } from '../../lib/playerBus';
import { usePrefersReducedMotion } from '../diagrams/animation/usePrefersReducedMotion';
import { whyFromAnswer } from '../../lib/stepText';
import type { Step } from '../../types/lesson';
import { SKIPPED, type PredictState } from '../../user/predict';
import { MathText } from './MathText';

interface Props {
  step: Step;
  state: PredictState;
  onClose: () => void;
  /** UI v3: a card on the page, not a pop-up. */
  inline?: boolean;
  /** UI v3: "Watch it run ▶" (inline): bring the animation into view; it is played after this. */
  onWatch?: () => void;
}

const letter = (k: number) => String.fromCharCode(65 + k);

export function QuestionPopup({ step, state, onClose, inline = false, onWatch }: Props) {
  const { predict, choice, choose } = state;
  const card = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();
  // the pop-up covers the scene, never the bubble bar with its controls
  const [box, setBox] = useState({ top: 60, bottom: 0 });
  useLayoutEffect(() => {
    if (inline) return;
    // again whenever the card changes (a code run draws its scene a moment after the step opens)
    const place = () => setBox((b) => {
      const n = popupBox();
      return n.top === b.top && n.bottom === b.bottom ? b : n;
    });
    place();
    const wrap = document.querySelector('.v25-cardwrap');
    // the card, and the scene inside it (it shrinks when the counter tiles appear after an answer)
    const ro = new ResizeObserver(place);
    if (wrap) ro.observe(wrap);
    let scene: Element | null = null;
    const watchScene = () => {
      const now = wrap?.querySelector('.v24-scene') ?? null;
      if (now === scene) return;
      if (scene) ro.unobserve(scene);
      scene = now;
      if (scene) ro.observe(scene);
    };
    watchScene();
    const mo = new MutationObserver(() => {
      watchScene();
      place();
    });
    if (wrap) mo.observe(wrap, { childList: true, subtree: true });
    window.addEventListener('resize', place);
    return () => {
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [inline]);

  // focus into the card, and back to where it was on close
  useEffect(() => {
    if (inline) return;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    card.current?.querySelector<HTMLElement>('.qpop__option:not(:disabled), .qpop__close')?.focus({ preventScroll: true });
    return () => {
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, [inline]);

  // Esc closes; Tab stays inside the card
  useEffect(() => {
    if (inline) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !card.current) return;
      const items = [...card.current.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]')];
      const first = items[0];
      const last = items.at(-1);
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose, inline]);

  if (!predict) return null;
  const done = choice !== null;
  const right = predict.options[predict.correct] ?? '';
  const { points, check, note } = whyFromAnswer(step.answer ?? []);
  const watch = () => {
    if (!done) choose(SKIPPED);
    if (inline) onWatch?.();
    else onClose();
    // the diagram unlocks (and may start by itself) on the next render: then play it
    window.setTimeout(() => playPlayer(), 150);
  };

  return (
    // data-overflow-ok: it lies over the scene on purpose (check:overflow's "text over text" rule)
    <div className={`qpop${inline ? ' is-inline' : ''}${reduced ? ' is-still' : ''}`} style={inline ? undefined : box} data-overflow-ok="">
      <div ref={card} className="qpop__card" {...(inline ? { role: 'group' } : { role: 'dialog', 'aria-modal': true })} aria-labelledby="qpop-q">
        {/* the question, the options, the verdict and Why scroll inside the card; the buttons stay */}
        <div className="qpop__body">
          <div className="qpop__top">
            <span className="qpop__tag">GUESS FIRST</span>
            <span className="qpop__sub">before you watch it run</span>
            {!inline && (
              <button type="button" className="qpop__close" aria-label="Close the question" onClick={onClose}>
                ✕
              </button>
            )}
          </div>
          <p id="qpop-q" className="qpop__q">
            <MathText text={predict.question} />
          </p>
          <div className="qpop__options predict__options" role="group" aria-label="Your guess">
            {predict.options.map((o, k) => {
              const isRight = done && k === predict.correct;
              const isWrongPick = done && k === choice && k !== predict.correct;
              return (
                <button
                  key={k}
                  type="button"
                  className={`qpop__option predict__option${isRight ? ' is-right' : ''}${isWrongPick ? ' is-wrong' : ''}${choice === k ? ' is-picked' : ''}`}
                  disabled={done}
                  aria-pressed={choice === k}
                  onClick={() => choose(k)}
                >
                  <span className="predict__letter" aria-hidden="true">
                    {letter(k)}
                  </span>
                  <MathText text={o} className="predict__text" />
                  <span className="predict__mark">{isRight ? (choice === k ? '✓ Your answer' : '✓ Answer') : isWrongPick ? '✗ Your pick' : ''}</span>
                </button>
              );
            })}
          </div>
          {done && (
            <div className={`qpop__verdict${choice === predict.correct ? ' is-right' : ''}`} aria-live="polite">
              <p className="qpop__verdict-head">
                {choice === predict.correct ? (
                  <>
                    Right! <MathText text={right} />.
                  </>
                ) : (
                  <>
                    The answer is {letter(predict.correct)}: <MathText text={right} />.
                  </>
                )}
              </p>
              {points.length > 0 ? (
                <ol className="qpop__why" aria-label="Explanation">
                  {points.map((pt, i) => (
                    <li key={i}>
                      <span className="qpop__n" aria-hidden="true">
                        {i + 1}
                      </span>
                      <span>
                        {pt.lead && (
                          <strong>
                            <MathText text={pt.lead} bold />
                          </strong>
                        )}{' '}
                        <MathText text={pt.rest} bold />
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                predict.why && (
                  <p className="qpop__why-text">
                    <MathText text={predict.why} bold />
                  </p>
                )
              )}
              {check && (
                <p className="qpop__check">
                  <span className="why__check-label">CHECK</span> <MathText text={check} bold />
                </p>
              )}
              {note && (
                <p className="qpop__note">
                  <MathText text={note} bold />
                </p>
              )}
            </div>
          )}
        </div>
        <div className="qpop__actions">
          {done ? (
            !inline && (
              <button type="button" className="qpop__link" onClick={onClose}>
                Close
              </button>
            )
          ) : (
            <button type="button" className="qpop__link" onClick={() => choose(SKIPPED)}>
              Show me the answer
            </button>
          )}
          <button type="button" className="qpop__watch" onClick={watch}>
            <span>Watch it run</span>
            <span className="qpop__watch-icon" aria-hidden="true">
              ▶
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
