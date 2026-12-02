// Practice questions at the end of a lesson (lesson.practice). They are NOT from the class notes:
// the section shows practice.label and practice.note, uses the Extra style, and is hidden in
// Notes only mode. Answers stay hidden until "Show answer" is clicked.

import { useId, useState } from 'react';
import { useReviewMode } from '../../lib/reviewMode';
import type { Practice, PracticeLevel, PracticeQuestion } from '../../types/lesson';

const LEVELS: { level: PracticeLevel; title: string }[] = [
  { level: 'easy', title: 'Easy' },
  { level: 'medium', title: 'Medium' },
  { level: 'hard', title: 'Hard' },
  { level: 'thinking', title: 'Thinking' },
];

export function PracticeSection({ practice }: { practice: Practice }) {
  const review = useReviewMode();

  return (
    <section className={`practice${review ? ' is-review' : ''}`} aria-labelledby="practice-title">
      <div className="practice__head">
        <h2 id="practice-title">Practice</h2>
        <span className="practice__label">{practice.label}</span>
      </div>
      <p className="practice__note">{practice.note}</p>

      {LEVELS.map(({ level, title }) => {
        const questions = practice.questions.filter((q) => q.level === level);
        if (questions.length === 0) return null;
        return (
          <div key={level} className="practice__group">
            <h3 className="practice__level">{title}</h3>
            <ol className="practice__list">
              {questions.map((question, i) => (
                <QuestionItem key={i} question={question} />
              ))}
            </ol>
          </div>
        );
      })}
    </section>
  );
}

function QuestionItem({ question }: { question: PracticeQuestion }) {
  const [open, setOpen] = useState(false);
  const answerId = useId();

  return (
    <li className="practice__item">
      <p className="practice__q">{question.q}</p>
      <button
        type="button"
        className="practice__toggle"
        aria-expanded={open}
        aria-controls={answerId}
        onClick={() => setOpen(!open)}
      >
        {open ? 'Hide answer' : 'Show answer'}
      </button>
      <p id={answerId} className="practice__answer" hidden={!open}>
        {question.answer}
      </p>
    </li>
  );
}
