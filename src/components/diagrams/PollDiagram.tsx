// `poll`: no props of its own. Draws the options of the step's interaction (docs/LESSON_FORMAT.md):
//   interaction "poll"         → the reader picks one option (saved per lesson). Answer NOT shown.
//   interaction "poll-reveal"  → the options again, the correct one highlighted green, plus
//                                what the reader chose earlier.
//
// The choices are real HTML <button>s (keyboard + screen reader friendly); SVG is only used
// for the small check / cross icons.

import { Link, useLocation } from 'react-router';
import { poll as pollNarration, pollReveal as revealNarration } from '../../lib/narration';
import { usePollChoice } from '../../lib/polls';
import { NarrationBox } from '../guide/NarrationBox';
import { flattenSteps, stepPath } from '../../lib/steps';
import type { Lesson, PollInteraction, PollRevealInteraction, Step } from '../../types/lesson';

interface PollDiagramProps {
  lesson: Lesson;
  step: Step;
}

const letter = (i: number) => String.fromCharCode(97 + i); // 0 → "a", like the notes

/** Step number (1-based, across the lesson) of the step with this id. */
function stepNumberOf(lesson: Lesson, stepId: string): number | undefined {
  return flattenSteps(lesson).find((f) => f.step.id === stepId)?.number;
}

export function PollDiagram({ lesson, step }: PollDiagramProps) {
  const interaction = step.interaction;

  if (interaction?.type === 'poll') {
    return <PollQuestion lesson={lesson} pollStepId={step.id} interaction={interaction} />;
  }
  if (interaction?.type === 'poll-reveal') {
    const pollStep = flattenSteps(lesson).find((f) => f.step.id === interaction.pollStep)?.step;
    if (pollStep?.interaction?.type === 'poll') {
      return <PollReveal lesson={lesson} poll={pollStep.interaction} reveal={interaction} />;
    }
  }
  // The file says "draw a poll" but gives nothing to draw: say so instead of guessing.
  return (
    <div className="diagram-placeholder" role="note">
      <code className="diagram-placeholder__type">poll</code>
      <span className="diagram-placeholder__hint">
        This step has no poll to show (missing or wrong interaction in the lesson file).
      </span>
    </div>
  );
}

interface PollQuestionProps {
  lesson: Lesson;
  pollStepId: string;
  interaction: PollInteraction;
}

function PollQuestion({ lesson, pollStepId, interaction }: PollQuestionProps) {
  const [choice, setChoice] = usePollChoice(lesson.id, pollStepId, interaction.options);
  const revealAt = stepNumberOf(lesson, interaction.revealAnswerAtStep);

  return (
    <div className="poll">
      <p className="poll__prompt" id={`poll-${pollStepId}`}>
        Your answer
      </p>
      <div className="poll__options" role="group" aria-labelledby={`poll-${pollStepId}`}>
        {interaction.options.map((option, i) => {
          const selected = option === choice;
          return (
            <button
              key={option}
              type="button"
              className={`poll-card${selected ? ' is-selected' : ''}`}
              aria-pressed={selected}
              onClick={() => setChoice(option)}
            >
              <span className="poll-card__letter" aria-hidden="true">
                {letter(i)}
              </span>
              <span className="poll-card__text">{option}</span>
              {selected && <span className="poll-tag">Your answer</span>}
            </button>
          );
        })}
      </div>
      <p className="poll__status">
        {choice
          ? `Saved. The answer is revealed${revealAt ? ` at step ${revealAt}` : ' later in this lesson'}.`
          : 'Pick one. You can change it any time.'}
      </p>
      <NarrationBox text={pollNarration(choice)} flashKey={choice ?? 'none'} />
    </div>
  );
}

interface PollRevealProps {
  lesson: Lesson;
  poll: PollInteraction;
  reveal: PollRevealInteraction;
}

function PollReveal({ lesson, poll, reveal }: PollRevealProps) {
  const [choice] = usePollChoice(lesson.id, reveal.pollStep, poll.options);
  const { search } = useLocation();
  const pollAt = stepNumberOf(lesson, reveal.pollStep);

  return (
    <div className="poll">
      <p className="poll__prompt">The answer</p>
      <ul className="poll__options">
        {poll.options.map((option, i) => {
          const isCorrect = option === reveal.correct;
          const isChosen = option === choice;
          return (
            <li
              key={option}
              className={`poll-card is-static${isCorrect ? ' is-correct' : ''}${isChosen && !isCorrect ? ' is-wrong' : ''}`}
            >
              <span className="poll-card__letter" aria-hidden="true">
                {letter(i)}
              </span>
              <span className="poll-card__text">
                <span className={isCorrect ? 'highlighter' : undefined}>{option}</span>
              </span>
              <span className="poll-card__tags">
                {isCorrect && (
                  <span className="poll-tag is-correct">
                    <CheckIcon /> <span>Correct answer</span>
                  </span>
                )}
                {isChosen && (
                  <span className={`poll-tag${isCorrect ? '' : ' is-wrong'}`}>
                    {!isCorrect && <CrossIcon />} <span>Your answer</span>
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="poll__status">
        {choice === null ? (
          <>
            You did not answer the poll.{' '}
            {pollAt !== undefined && (
              <Link to={stepPath(lesson.id, pollAt, search)}>Answer it at step {pollAt}</Link>
            )}
          </>
        ) : choice === reveal.correct ? (
          <>You chose “{choice}”: correct!</>
        ) : (
          <>
            You chose “{choice}”. The answer is “{reveal.correct}”.
          </>
        )}
      </p>
      <NarrationBox text={revealNarration(reveal.correct, choice, pollAt ?? 0)} flashKey={choice ?? 'none'} />
    </div>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CrossIcon() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
      <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
