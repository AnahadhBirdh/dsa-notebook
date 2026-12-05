// #/concept/:id: a theory page (docs/LEARN_MODE.md "Theory pages"): table of contents from the
// ## headings, reading time, the page, "Used in" and "← Back to Class N, step M" when opened from a
// step (?from=class-06/6). Everything on it is added content except the notes blocks.

import { Link, useParams, useSearchParams } from 'react-router';
import { ConceptBody } from '../components/concepts/ConceptBody';
import { conceptPage } from '../lib/concepts';
import { stepsUsing } from '../lib/learn';
import { loadLessons } from '../lib/loadLessons';
import { NotFound } from './NotFound';

function stepLabel(lessonId: string, stepId: string) {
  const lesson = loadLessons().lessons.find((l) => l.id === lessonId);
  const steps = lesson?.sections.flatMap((s) => s.steps) ?? [];
  const k = steps.findIndex((s) => s.id === stepId);
  return lesson && k >= 0 ? { path: `/lesson/${lessonId}/${k + 1}`, text: `Class ${lesson.classNumber}, step ${k + 1}: ${steps[k]?.title ?? ''}`, classNumber: lesson.classNumber, number: k + 1 } : null;
}

export default function ConceptPage() {
  const { id = '' } = useParams();
  const [search] = useSearchParams();
  const page = conceptPage(id);
  if (!page) return <NotFound />;
  const from = search.get('from');
  const back = from ? (() => {
    const [lessonId, n] = from.split('/');
    const lesson = loadLessons().lessons.find((l) => l.id === lessonId);
    return lesson && n ? { path: `/lesson/${lessonId}/${n}`, text: `← Back to Class ${lesson.classNumber}, step ${n}` } : null;
  })() : null;
  const toc = page.blocks.filter((b): b is Extract<typeof b, { kind: 'heading' }> => b.kind === 'heading' && b.level === 2);
  const used = stepsUsing(id).map((u) => stepLabel(u.lessonId, u.stepId)).filter((x): x is NonNullable<typeof x> => x !== null);
  return (
    <article className="page concept" aria-labelledby="concept-title">
      <p className="concept__top">
        {back ? <Link to={back.path}>{back.text}</Link> : <Link to="/concepts">← All theory pages</Link>}
      </p>
      <p className="concept__label">Theory page · added to the notes (the notes' own lines are marked)</p>
      <h1 id="concept-title" className="concept__title">
        {page.meta.title}
      </h1>
      <p className="concept__meta">
        {page.minutes} min read
        {page.meta.prerequisites.length > 0 && (
          <>
            {' '}· before this:{' '}
            {page.meta.prerequisites.map((p, k) => (
              <span key={p}>
                {k > 0 && ', '}
                <Link to={`/concept/${p}`}>{conceptPage(p)?.meta.title ?? p}</Link>
              </span>
            ))}
          </>
        )}
      </p>
      <nav className="concept__toc" aria-label="On this page">
        <p className="concept__toc-title">On this page</p>
        <ol>
          {toc.map((h) => (
            <li key={h.id}>
              <button type="button" className="concept__toc-link" onClick={() => document.getElementById(`c-${h.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
                {h.text}
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <div className="concept__body">
        <ConceptBody blocks={page.blocks} />
      </div>
      {used.length > 0 && (
        <section className="concept__used" aria-label="Used in">
          <h2 className="concept__h2">Used in</h2>
          <ul>
            {used.map((u) => (
              <li key={u.path}>
                <Link to={u.path}>{u.text}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {page.meta.next.length > 0 && (
        <p className="concept__next">
          Next:{' '}
          {page.meta.next.map((p, k) => (
            <span key={p}>
              {k > 0 && ' · '}
              <Link to={`/concept/${p}`}>{conceptPage(p)?.meta.title ?? p}</Link>
            </span>
          ))}
        </p>
      )}
    </article>
  );
}
