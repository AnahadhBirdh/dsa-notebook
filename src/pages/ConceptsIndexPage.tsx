// #/concepts: every theory page, grouped by class, with a search over titles and headings
// (docs/LEARN_MODE.md "Read the theory").
import { useState } from 'react';
import { Link } from 'react-router';
import { allConcepts } from '../lib/concepts';
import { loadLessons } from '../lib/loadLessons';

export default function ConceptsIndexPage() {
  const [q, setQ] = useState('');
  const lessons = loadLessons().lessons;
  const query = q.trim().toLowerCase();
  const pages = allConcepts().filter((p) => {
    if (!query) return true;
    const heads = p.blocks.flatMap((b) => (b.kind === 'heading' ? [b.text] : []));
    return [p.meta.title, ...heads].some((t) => t.toLowerCase().includes(query));
  });
  const groups = lessons
    .map((l) => ({ lesson: l, pages: pages.filter((p) => p.meta.classes[0] === l.id) }))
    .filter((g) => g.pages.length > 0);
  return (
    <div className="page concept-index">
      <h1>Theory pages</h1>
      <p className="concept__label">Added to the notes: each page explains one idea and quotes the notes it is built on.</p>
      <label className="concept-index__search">
        Search{' '}
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Titles and headings" aria-label="Search theory pages" />
      </label>
      {groups.map((g) => (
        <section key={g.lesson.id} aria-label={`Class ${g.lesson.classNumber}`}>
          <h2>
            Class {g.lesson.classNumber} · {g.lesson.title}
          </h2>
          <ul className="concept-index__list">
            {g.pages.map((p) => (
              <li key={p.meta.id}>
                <Link to={`/concept/${p.meta.id}`}>{p.meta.title}</Link> <span className="pg-muted">({p.minutes} min)</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {groups.length === 0 && <p className="pg-muted">No theory page matches “{q}”.</p>}
    </div>
  );
}
