import { Link } from 'react-router';
import { APP_NAME, APP_TAGLINE } from '../config';
import { loadLessons } from '../lib/loadLessons';
import type { Lesson, ModuleMapDiagram } from '../types/lesson';

interface Roadmap {
  diagram: ModuleMapDiagram;
  classNumber: number;
  page: number;
}

/** The course roadmap is the first module-map diagram in the Class 0 lesson (never hard-coded). */
function findRoadmap(lessons: Lesson[]): Roadmap | null {
  const intro = lessons.find((lesson) => lesson.classNumber === 0);
  if (!intro) return null;
  for (const section of intro.sections) {
    for (const step of section.steps) {
      if (step.diagram.type === 'module-map') {
        return { diagram: step.diagram, classNumber: intro.classNumber, page: step.source.page };
      }
    }
  }
  return null;
}

function stepCount(lesson: Lesson): number {
  return lesson.sections.reduce((total, section) => total + section.steps.length, 0);
}

export function HomePage() {
  const { lessons, invalid } = loadLessons();
  const roadmap = findRoadmap(lessons);

  return (
    <div className="page">
      <section className="home-intro">
        <h1>{APP_NAME}</h1>
        <p>{APP_TAGLINE}</p>
      </section>

      <section className="home-section" aria-labelledby="roadmap-heading">
        <div className="home-section__head">
          <h2 id="roadmap-heading">Course roadmap</h2>
          {roadmap && (
            <span className="source-label">
              Class {roadmap.classNumber} · page {roadmap.page}
            </span>
          )}
        </div>
        {roadmap ? (
          <div className="roadmap">
            {roadmap.diagram.groups.map((group) => (
              <article key={group.name} className="roadmap-card">
                <h3>
                  <span className="highlighter">{group.name}</span>
                </h3>
                <ol>
                  {group.items.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ol>
              </article>
            ))}
          </div>
        ) : (
          <p className="empty-note">
            The roadmap is not available: it comes from the Class 0 lesson file, which is
            missing or invalid.
          </p>
        )}
      </section>

      <section className="home-section" aria-labelledby="lessons-heading">
        <div className="home-section__head">
          <h2 id="lessons-heading">Lessons</h2>
        </div>
        {lessons.length === 0 && invalid.length === 0 ? (
          <p className="empty-note">No lessons yet.</p>
        ) : (
          <ul className="lesson-list">
            {lessons.map((lesson) => (
              <li key={lesson.id}>
                <Link to={`/lesson/${lesson.id}/1`} className="lesson-card">
                  <span className="lesson-card__title">
                    Class {lesson.classNumber} · {lesson.title}
                  </span>
                  <span className="lesson-card__meta">{stepCount(lesson)} steps</span>
                </Link>
              </li>
            ))}
            {invalid.map((file) => (
              <li key={file.fileId}>
                <div className="lesson-card lesson-card--invalid">
                  <span className="lesson-card__title">{file.fileId}.json</span>
                  <span className="invalid-label">
                    <span aria-hidden="true">⚠</span> invalid lesson file
                  </span>
                  <details className="invalid-details">
                    <summary>Show {file.errors.length} error(s)</summary>
                    <ul>
                      {file.errors.map((error, i) => (
                        <li key={i}>{error}</li>
                      ))}
                    </ul>
                  </details>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
