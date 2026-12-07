// Practice questions at the end of a lesson (lesson.practice). They are NOT from the class notes:
// the section shows practice.label and practice.note and uses the Extra style. Answers stay hidden
// until "Show answer" is clicked.

import { useId, useState } from 'react';
import { useReviewMode } from '../../lib/reviewMode';
import type { Practice, PracticeLevel, PracticeProblem, PracticeQuestion } from '../../types/lesson';

const PLATFORM: Record<PracticeProblem['platform'], string> = { gfg: 'GeeksforGeeks', leetcode: 'LeetCode', interviewbit: 'InterviewBit', hackerrank: 'HackerRank' };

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

      {practice.problems && practice.problems.length > 0 && (
        <div className="practice__group">
          <h3 className="practice__level">Problems to solve</h3>
          <ul className="practice__problems">
            {practice.problems.map((p) => (
              <li key={p.url} className="practice__problem">
                <span className={`practice__type is-${p.type}`} title={p.type === 'classwork' ? 'Classwork' : 'Homework'}>
                  {p.type === 'classwork' ? 'CW' : 'HW'}
                  <span className="sr-only"> ({p.type})</span>
                </span>
                <a className="practice__link" href={p.url} target="_blank" rel="noopener noreferrer">
                  {p.name}
                  <span className="sr-only"> (opens {PLATFORM[p.platform]} in a new tab)</span>
                </a>
                <span className="practice__chip">{PLATFORM[p.platform]}</span>
                <span className={`practice__chip is-${p.difficulty}`}>{p.difficulty}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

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
