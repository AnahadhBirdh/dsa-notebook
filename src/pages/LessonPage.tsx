// Temporary placeholder (Phase 2) so the home page links lead somewhere.
// The real lesson page (steps, diagrams, navigation) is built in Phase 3.
import { Link, useParams } from 'react-router';
import { loadLessons } from '../lib/loadLessons';
import { NotFound } from './NotFound';

export function LessonPage() {
  const { lessonId } = useParams();
  const lesson = loadLessons().lessons.find((l) => l.id === lessonId);
  if (!lesson) return <NotFound />;

  return (
    <div className="page notice-page">
      <h1>
        Class {lesson.classNumber} · {lesson.title}
      </h1>
      <p>The lesson page is not built yet.</p>
      <Link to="/">Back to the home page</Link>
    </div>
  );
}
