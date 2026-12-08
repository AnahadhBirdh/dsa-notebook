// #/concept/:id: a theory page (docs/PAGES_V2_5.md section 3), three columns on one screen.
//   Left    the pages grouped by class, with search and reading time (the open one highlighted)
//   Middle  the article (scrolls inside its card): eyebrow, title, the page's own "In one line" as
//           the intro, From the notes (the mentor's real lines with their pages), Try it, The rule
//           (an item of the page's own Recap), then the page's sections (callouts, Check yourself)
//   Right   On this page (read / current / not yet, from the scroll position), See it in the
//           lessons, Practise this
// Everything on it is added content except the notes' lines. "← Back to Class N, step M" when
// opened from a step (?from=class-06/6).

import helpText from '../data/help-text.json';
import { Help } from '../components/layout/Help';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { ConceptBody, InlineText } from '../components/concepts/ConceptBody';
import { TryIt } from '../components/concepts/TryIt';
import { MathText } from '../components/lesson/MathText';
import { allConcepts, conceptPage } from '../lib/concepts';
import type { ConceptBlock } from '../lib/conceptMarkdown';
import { stepsUsing } from '../lib/learn';
import { loadLessons } from '../lib/loadLessons';
import { loadPractice } from '../lib/practice/load';
import { useProvideAskAbout, type AskPage } from '../lib/askAbout';
import { useScreenTop } from '../lib/useScreenTop';
import { NotFound } from './NotFound';

/** Which item of the page's own Recap list is "The rule". */
const RULE_ITEM: Record<string, number> = { iteration: 2, 'constant-time': 0, constraints: 1, 'instructions-and-tle': 3, 'space-complexity': 2 };

function stepInfo(lessonId: string, stepId: string) {
  const lesson = loadLessons().lessons.find((l) => l.id === lessonId);
  const steps = lesson?.sections.flatMap((s) => s.steps) ?? [];
  const k = steps.findIndex((s) => s.id === stepId);
  const step = steps[k];
  return lesson && step ? { lesson, step, number: k + 1, path: `/lesson/${lessonId}/${k + 1}` } : null;
}

/** The text of a section: the blocks after a ## heading up to the next one. */
function section(blocks: ConceptBlock[], title: string): ConceptBlock[] {
  const start = blocks.findIndex((b) => b.kind === 'heading' && b.level === 2 && b.text === title);
  if (start < 0) return [];
  const end = blocks.findIndex((b, k) => k > start && b.kind === 'heading' && b.level === 2);
  return blocks.slice(start + 1, end < 0 ? undefined : end);
}

/** The AI helper on a theory page: the context of the first step that uses the idea (or the course). */
function theoryAsk(id: string): AskPage {
  const label = `Theory · ${conceptPage(id)?.meta.title ?? id}`;
  const first = stepsUsing(id).map((u) => stepInfo(u.lessonId, u.stepId)).find((x) => x !== null);
  return {
    about: first
      ? { lessonId: first.lesson.id, stepNumber: first.number, label, chip: label, conversation: `theory:${id}` }
      : { lessonId: 'app', stepNumber: 0, label, chip: label, conversation: `theory:${id}` },
  };
}

export default function ConceptPage() {
  const { id = '' } = useParams();
  const page = conceptPage(id);
  if (!page) return <NotFound />;
  return <TheoryView key={id} id={id} />;
}

function TheoryView({ id }: { id: string }) {
  const [search] = useSearchParams();
  const page = conceptPage(id) as NonNullable<ReturnType<typeof conceptPage>>;
  const pageRef = useRef<HTMLDivElement>(null);
  useScreenTop(pageRef);
  const article = useRef<HTMLDivElement>(null);
  const lessons = loadLessons().lessons;
  const classOf = lessons.find((l) => l.id === page.meta.classes[0]);
  const from = search.get('from');
  const back = from
    ? (() => {
        const [lessonId, n] = from.split('/');
        const lesson = lessons.find((l) => l.id === lessonId);
        return lesson && n ? { path: `/lesson/${lessonId}/${n}`, text: `← Back to Class ${lesson.classNumber}, step ${n}` } : null;
      })()
    : null;

  const intro = section(page.blocks, 'In one line').find((b): b is Extract<ConceptBlock, { kind: 'para' }> => b.kind === 'para');
  const recap = section(page.blocks, 'Recap').find((b): b is Extract<ConceptBlock, { kind: 'list' }> => b.kind === 'list');
  const rule = recap?.items[RULE_ITEM[id] ?? 0] ?? null;
  // the body without its "In one line" (it is the intro above)
  const body = useMemo(() => {
    const start = page.blocks.findIndex((b) => b.kind === 'heading' && b.level === 2 && b.text === 'In one line');
    if (start < 0) return page.blocks;
    const end = page.blocks.findIndex((b, k) => k > start && b.kind === 'heading' && b.level === 2);
    return [...page.blocks.slice(0, start), ...page.blocks.slice(end < 0 ? page.blocks.length : end)];
  }, [page.blocks]);
  // From the notes: the first two notes blocks the page quotes
  const notes = page.blocks.flatMap((b) => (b.kind === 'notes' ? [b] : [])).slice(0, 2).map((b) => stepInfo(b.lesson, b.step)).filter((x): x is NonNullable<typeof x> => x !== null);
  const pagesText = [...new Set(notes.map((n) => n.step.source.page))].join(' and ');

  const toc = [
    { id: 'th2-idea', text: 'The idea' },
    ...(notes.length ? [{ id: 'th2-notes', text: 'From the notes' }] : []),
    { id: 'th2-try', text: 'Try it' },
    ...(rule ? [{ id: 'th2-rule', text: 'The rule' }] : []),
    ...page.blocks.filter((b): b is Extract<ConceptBlock, { kind: 'heading' }> => b.kind === 'heading' && b.level === 2 && b.text !== 'In one line').map((h) => ({ id: `c-${h.id}`, text: h.text })),
  ];
  // On this page: read / current / not yet, from the scroll position inside the article
  const [current, setCurrent] = useState(0);
  useEffect(() => {
    const box = article.current;
    if (!box) return;
    const onScroll = () => {
      const top = box.getBoundingClientRect().top + 80;
      let k = 0;
      toc.forEach((t, i) => {
        const el = document.getElementById(t.id);
        if (el && el.getBoundingClientRect().top <= top) k = i;
      });
      setCurrent(k);
    };
    onScroll();
    box.addEventListener('scroll', onScroll, { passive: true });
    return () => box.removeEventListener('scroll', onScroll);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the headings are fixed for this page
  }, [id]);

  const used = stepsUsing(id).map((u) => stepInfo(u.lessonId, u.stepId)).filter((x): x is NonNullable<typeof x> => x !== null);
  // Practise this: the questions built on the steps that use this idea
  const bank = loadPractice();
  const usedKeys = new Set(stepsUsing(id).map((u) => `${u.lessonId}/${u.stepId}`));
  const practice = bank.questions.filter((q) => q.topics.some((t) => usedKeys.has(`${t.lesson}/${t.step}`))).map((q) => q.id);

  // the AI helper is about this page
  const askPage = useMemo(() => theoryAsk(id), [id]);
  useProvideAskAbout(askPage);

  useEffect(() => {
    document.title = `${page.meta.title} · Theory`;
  }, [page.meta.title]);

  return (
    <div ref={pageRef} className="th2">
      <TheoryList current={id} />

      <article className="pages-card th2-article" aria-labelledby="concept-title">
        <div ref={article} className="th2-article__scroll">
          {back && (
            <p className="th2-back">
              <Link to={back.path}>{back.text}</Link>
            </p>
          )}
          <p className="th2-eyebrow">
            THEORY{classOf ? ` · CLASS ${classOf.classNumber}` : ''} · {page.minutes} MIN READ
          </p>
          <h1 id="concept-title" className="th2-title">
            {page.meta.title}
          </h1>
          <p className="page-how">{helpText.pages.theory} <Help label="Theory" text={helpText.features.theory} /></p>
          <p className="th2-added">Theory page · added to the notes (the notes&apos; own lines are marked)</p>
          {intro && (
            <p id="th2-idea" className="th2-intro">
              <InlineText text={intro.text} />
            </p>
          )}
          {notes.length > 0 && (
            <figure id="th2-notes" className="th2-notes">
              <figcaption className="th2-notes__head">
                FROM THE NOTES · CLASS {notes[0]?.lesson.classNumber}, PAGE{notes.length > 1 && pagesText.includes('and') ? 'S' : ''} {pagesText}
              </figcaption>
              <div className="notes th2-notes__paper">
                {notes.flatMap((n) =>
                  n.step.notes.map((line, i) => (
                    <p key={`${n.step.id}-${i}`} className="notes__line">
                      <MathText text={line} />
                    </p>
                  )),
                )}
              </div>
            </figure>
          )}
          <TryIt id={id} />
          {rule && (
            <section id="th2-rule" className="th2-section" aria-labelledby="th2-rule-title">
              <h2 id="th2-rule-title" className="th2-h2">
                The rule
              </h2>
              <p className="th2-rule">
                <InlineText text={rule} />
              </p>
            </section>
          )}
          <div className="concept__body th2-body">
            <ConceptBody blocks={body} />
          </div>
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
        </div>
      </article>

      <aside className="th2-right" aria-label="About this page">
        <nav className="pages-card th2-box" aria-label="On this page">
          <p className="th2-box__title">ON THIS PAGE</p>
          <ol className="th2-toc">
            {toc.map((t, k) => (
              <li key={t.id} className={k < current ? 'is-read' : k === current ? 'is-current' : ''}>
                <button type="button" className="th2-toc__link" onClick={() => document.getElementById(t.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
                  {t.text}
                </button>
              </li>
            ))}
          </ol>
        </nav>
        {used.length > 0 && (
          <section className="pages-card th2-box th2-used" aria-label="See it in the lessons">
            <p className="th2-box__title">SEE IT IN THE LESSONS</p>
            {used.map((u) => (
              <Link key={u.path} to={u.path} className="th2-card">
                <span className="th2-card__small">
                  Class {u.lesson.classNumber} · page {u.step.source.page}
                </span>
                <span className="th2-card__title">
                  <MathText text={u.step.title} /> →
                </span>
              </Link>
            ))}
          </section>
        )}
        {practice.length > 0 && (
          <section className="th2-practise" aria-label="Practise this">
            <p className="th2-practise__title">PRACTISE THIS</p>
            <p className="th2-practise__sub">
              {practice.length} practice question{practice.length === 1 ? '' : 's'} on {page.meta.title.split(':')[0]?.toLowerCase()}
            </p>
            <Link className="th2-practise__btn" to={`/practice?list=${practice.join(',')}`}>
              Start →
            </Link>
          </section>
        )}
      </aside>
    </div>
  );
}

/** The left column: every page, grouped by class, with a search over titles and headings. */
export function TheoryList({ current }: { current: string | null }) {
  const [q, setQ] = useState('');
  const lessons = loadLessons().lessons;
  const query = q.trim().toLowerCase();
  const pages = allConcepts().filter((p) => {
    if (!query) return true;
    const heads = p.blocks.flatMap((b) => (b.kind === 'heading' ? [b.text] : []));
    return [p.meta.title, ...heads].some((t) => t.toLowerCase().includes(query));
  });
  const groups = lessons.map((l) => ({ lesson: l, pages: pages.filter((p) => p.meta.classes[0] === l.id) })).filter((g) => g.pages.length > 0);
  return (
    <nav className="pages-card th2-left" aria-label="Theory pages">
      <div className="th2-left__head">
        <p className="th2-h1">Theory</p>
        <p className="th2-muted">One idea per page, built on the notes</p>
        <input type="search" className="th2-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search theory…" aria-label="Search theory pages" />
      </div>
      <div className="th2-left__list">
        {groups.map((g) => (
          <section key={g.lesson.id} aria-label={`Class ${g.lesson.classNumber}`}>
            <p className="th2-group">
              CLASS {g.lesson.classNumber} · {g.lesson.title.split(':')[0]?.toUpperCase()}
            </p>
            {g.pages.map((p) => (
              <Link key={p.meta.id} to={`/concept/${p.meta.id}`} className={`th2-item${p.meta.id === current ? ' is-current' : ''}`} aria-current={p.meta.id === current ? 'page' : undefined}>
                <span>{p.meta.title}</span>
                <span className="th2-item__min">{p.minutes} min</span>
              </Link>
            ))}
          </section>
        ))}
        {groups.length === 0 && <p className="th2-muted">No theory page matches “{q}”.</p>}
        <p className="th2-more">New pages appear here as more classes are added.</p>
      </div>
    </nav>
  );
}
