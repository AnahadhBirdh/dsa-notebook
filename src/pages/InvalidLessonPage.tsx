import { Link } from 'react-router';
import type { InvalidLessonFile } from '../lib/loadLessons';

/** Shown instead of a lesson whose file failed validation. The app never guesses its content. */
export function InvalidLessonPage({ file }: { file: InvalidLessonFile }) {
  return (
    <div className="page">
      <div className="lesson-card lesson-card--invalid" role="alert">
        <h1 className="lesson-card__title">
          {file.fileId}.json
          <span className="invalid-label">
            <span aria-hidden="true">⚠</span> invalid lesson file
          </span>
        </h1>
        <p>This lesson cannot be shown because its file has errors. Run <code>npm run check:lessons</code> for details.</p>
        <ul className="invalid-errors">
          {file.errors.map((error, i) => (
            <li key={i}>{error}</li>
          ))}
        </ul>
      </div>
      <p>
        <Link to="/">Back to the home page</Link>
      </p>
    </div>
  );
}
