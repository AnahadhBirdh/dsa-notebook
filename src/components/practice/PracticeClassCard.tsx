// End of a lesson: "Practice this class: 8 questions (2 code)" with the first 3 titles and
// "Start practising →" (docs/PRACTICE.md "Where it appears"). Replaces the old inline list.

import { Link } from 'react-router';
import { usePractice, progressOf } from '../../lib/practice/progress';
import type { PracticeFile } from '../../types/practice';
import { PracticeLabel } from './PracticeLabel';
import { MathText } from '../lesson/MathText';

export function PracticeClassCard({ file, classNumber }: { file: PracticeFile; classNumber: number }) {
  const practice = usePractice();
  const code = file.questions.filter((q) => q.kind === 'code').length;
  const solved = file.questions.filter((q) => progressOf(practice, q.id).status === 'solved').length;
  return (
    <section className="pr-card" aria-labelledby="pr-card-title">
      <h2 id="pr-card-title">
        <span aria-hidden="true">🎯</span> Practice this class: {file.questions.length} questions{code ? ` (${code} code)` : ''}
      </h2>
      <PracticeLabel />
      <ul>
        {file.questions.slice(0, 3).map((q) => (
          <li key={q.id}>
            <Link to={`/practice/${q.id}?class=${file.lesson}`}>
              <MathText text={q.title} />
            </Link>
          </li>
        ))}
      </ul>
      <p className="pr-muted">
        {solved} of {file.questions.length} solved in Class {classNumber}
      </p>
      <Link className="pr-btn is-main" to={`/practice?class=${file.lesson}`}>
        Start practising →
      </Link>
    </section>
  );
}

/** Under a step's source chip: "Practise this: 2 questions". */
export function PractiseThisChip({ lessonId, stepId, count }: { lessonId: string; stepId: string; count: number }) {
  if (count === 0) return null;
  return (
    <Link className="pr-practise-chip" to={`/practice?topic=${encodeURIComponent(`${lessonId}/${stepId}`)}`}>
      <span aria-hidden="true">🎯</span> <span>Practise this: {count} question{count === 1 ? '' : 's'}</span>
    </Link>
  );
}
