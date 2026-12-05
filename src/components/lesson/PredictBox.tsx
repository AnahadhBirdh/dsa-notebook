// "Guess first" (docs/LESSON_FORMAT.md, `predict`): the question and its options as big tappable
// cards. After a choice (or "Show answer"): right / wrong with the "why"; the step's answer and the
// diagram's Play are unlocked. The choice is remembered (My Notes store).
import { NarrationBox } from '../guide/NarrationBox';
import { predictNarration, SKIPPED, type PredictState } from '../../user/predict';
import { MathText } from './MathText';

export function PredictBox({ state }: { state: PredictState }) {
  const { predict, choice, choose } = state;
  if (!predict) return null;
  const done = choice !== null;
  return (
    <div className="predict">
      <p className="predict__q">
        <span className="predict__tag">Guess first</span> <MathText text={predict.question} />
      </p>
      <div className="predict__options" role="group" aria-label="Your guess">
        {predict.options.map((o, k) => {
          const isRight = done && k === predict.correct;
          const isWrongPick = done && k === choice && k !== predict.correct;
          return (
            <button
              key={k}
              type="button"
              className={`predict__option${isRight ? ' is-right' : ''}${isWrongPick ? ' is-wrong' : ''}${choice === k ? ' is-picked' : ''}`}
              disabled={done}
              aria-pressed={choice === k}
              onClick={() => choose(k)}
            >
              <span className="predict__letter" aria-hidden="true">
                {String.fromCharCode(65 + k)}
              </span>
              <MathText text={o} className="predict__text" />
              <span className="predict__mark">{isRight ? (choice === k ? '✓ Your answer' : '✓ Answer') : isWrongPick ? '✗ Your pick' : ''}</span>
            </button>
          );
        })}
      </div>
      {!done && (
        <button type="button" className="predict__show" onClick={() => choose(SKIPPED)}>
          Show answer
        </button>
      )}
      <NarrationBox text={predictNarration(predict, choice)} />
    </div>
  );
}
