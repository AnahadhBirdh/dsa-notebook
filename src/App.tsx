// Temporary default page (Phase 1). Only proves that lessons load and validate.
// The real app shell and pages come in Phase 2.
import { APP_NAME } from './config';
import { loadLessons } from './lib/loadLessons';

export default function App() {
  const { lessons, invalid } = loadLessons();

  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: '1.5rem' }}>
      <h1>{APP_NAME}</h1>
      <p>
        {lessons.length} valid lesson file(s), {invalid.length} invalid.
      </p>
      <ul>
        {lessons.map((lesson) => (
          <li key={lesson.id}>
            Class {lesson.classNumber} · {lesson.title}
          </li>
        ))}
        {invalid.map((file) => (
          <li key={file.fileId}>
            <strong>{file.fileId}: invalid lesson file</strong>
            <ul>
              {file.errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </main>
  );
}
