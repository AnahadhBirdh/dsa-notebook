// `syllabus` (interactive): an explorer for the course plan table (docs/LESSON_FORMAT.md).
//   dataset (name of an entry in lesson.datasets: { modules: { name, page, classes: { name, page,
//   subtopics }[] }[] }), focusModule?, search?, lessonLinks?
//
// One card per module (number, name, class count). Opening a card slides it open (200 ms) and
// shows its classes as a numbered list, each with its subtopics as chips. "[Master Class]" in a
// class name is shown as a ★ badge instead. Classes with a lesson in this app get an
// "In this app →" chip. Review mode shows each module's and class's source page.
//
// focusModule: that card starts open and is scrolled into view INSIDE the list (the list has its
// own scroll box), so the page itself does not jump.
//
// Search (see matchClass): the query is split into words; a class matches when EVERY word appears
// somewhere in its module name, class name or subtopics (case and accents ignored). Matching
// modules open by themselves; within a class, only the subtopics that contain a word are listed
// (all of them if the match was in the class or module name). Every match is highlighted.

import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { SyllabusDatasetSchema } from '../../lib/lessonSchema';
import { useReviewMode } from '../../lib/reviewMode';
import type { SyllabusClass, SyllabusDataset, SyllabusDiagram as SyllabusData } from '../../types/lesson';
import { usePrefersReducedMotion } from './animation/usePrefersReducedMotion';

const MASTER = '[Master Class]';

interface Props {
  diagram: SyllabusData;
  datasets: Record<string, unknown> | undefined;
}

export function SyllabusDiagram({ diagram, datasets }: Props) {
  const data = useMemo(() => {
    const parsed = SyllabusDatasetSchema.safeParse(datasets?.[diagram.dataset]);
    return parsed.success ? parsed.data : null;
  }, [datasets, diagram.dataset]);

  if (!data) {
    // The validator prevents this; never guess the content.
    return (
      <div className="diagram-placeholder" role="note">
        <code className="diagram-placeholder__type">syllabus</code>
        <span className="diagram-placeholder__hint">Dataset “{diagram.dataset}” is missing or has the wrong shape.</span>
      </div>
    );
  }
  return <Explorer diagram={diagram} data={data} />;
}

/** Lower case without accents, for comparing. */
const normalize = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

interface IndexedClass {
  cls: SyllabusClass;
  module: number;
  number: number;
  /** Normalized module name, class name, subtopics. */
  moduleText: string;
  nameText: string;
  subtopicTexts: string[];
}

interface ClassMatch {
  item: IndexedClass;
  /** Indexes of the subtopics to list. */
  subtopics: number[];
}

/** Does this class match every word of the query? Returns which subtopics to list. */
function matchClass(item: IndexedClass, words: string[]): ClassMatch | null {
  const all = [item.moduleText, item.nameText, ...item.subtopicTexts].join(' \u0000 ');
  if (!words.every((w) => all.includes(w))) return null;
  const inName = words.some((w) => item.nameText.includes(w) || item.moduleText.includes(w));
  const hits = item.subtopicTexts.map((s, i) => (words.some((w) => s.includes(w)) ? i : -1)).filter((i) => i >= 0);
  return {
    item,
    subtopics: inName || hits.length === 0 ? item.subtopicTexts.map((_, i) => i) : hits,
  };
}

function Explorer({ diagram, data }: { diagram: SyllabusData; data: SyllabusDataset }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Set<number>>(() => {
    const focus = data.modules.findIndex((m) => m.name === diagram.focusModule);
    return new Set(focus >= 0 ? [focus] : []);
  });
  const listRef = useRef<HTMLDivElement>(null);
  const focusRef = useRef<HTMLElement>(null);
  const searchId = useId();
  const reduced = usePrefersReducedMotion();
  const review = useReviewMode();
  const { search } = useLocation();

  // Built once per dataset: normalized text for fast searching (~100 classes, ~400 subtopics).
  const index = useMemo<IndexedClass[]>(
    () =>
      data.modules.flatMap((module, m) =>
        module.classes.map((cls, c) => ({
          cls,
          module: m,
          number: c + 1,
          moduleText: normalize(module.name),
          nameText: normalize(cls.name),
          subtopicTexts: cls.subtopics.map(normalize),
        })),
      ),
    [data],
  );
  const links = useMemo(() => new Map((diagram.lessonLinks ?? []).map((l) => [l.class, l.lessonId])), [diagram.lessonLinks]);

  const words = useMemo(() => normalize(query).split(/\s+/).filter(Boolean), [query]);
  const searching = diagram.search === true && words.length > 0;
  const matches = useMemo(() => {
    if (!searching) return null;
    const byModule = new Map<number, ClassMatch[]>();
    for (const item of index) {
      const match = matchClass(item, words);
      if (match) byModule.set(item.module, [...(byModule.get(item.module) ?? []), match]);
    }
    return byModule;
  }, [searching, index, words]);
  const matchCount = matches ? [...matches.values()].reduce((n, list) => n + list.length, 0) : 0;

  // focusModule: scroll the open card into view inside the list (not the page).
  useEffect(() => {
    const list = listRef.current;
    const card = focusRef.current;
    if (!list || !card) return;
    list.scrollTo({ top: card.offsetTop - list.offsetTop - 8, behavior: reduced ? 'auto' : 'smooth' });
  }, [reduced]);

  const toggle = (m: number) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(m)) next.delete(m);
      else next.add(m);
      return next;
    });

  return (
    <div className="syl">
      {diagram.search && (
        <div className="syl-search">
          <label htmlFor={searchId}>Search classes and topics</label>
          <input
            id={searchId}
            type="search"
            value={query}
            placeholder="e.g. binary, recursion, heap"
            onChange={(e) => setQuery(e.target.value)}
          />
          <p className="syl-search__count" aria-live="polite">
            {searching ? `${matchCount} class${matchCount === 1 ? '' : 'es'} match in ${matches?.size ?? 0} module${matches?.size === 1 ? '' : 's'}` : `${index.length} classes in ${data.modules.length} modules`}
          </p>
        </div>
      )}

      <div className="syl-list" ref={listRef}>
        {data.modules.map((module, m) => {
          const moduleMatches = matches?.get(m);
          if (searching && !moduleMatches) return null;
          const isOpen = searching || open.has(m);
          const bodyId = `${searchId}-m${m}`;
          const isFocus = module.name === diagram.focusModule;
          const classes: ClassMatch[] =
            moduleMatches ?? index.filter((i) => i.module === m).map((item) => ({ item, subtopics: item.cls.subtopics.map((_, k) => k) }));
          return (
            <section key={m} className={`syl-module${isOpen ? ' is-open' : ''}${isFocus ? ' is-focus' : ''}`} ref={isFocus ? focusRef : undefined}>
              <h2 className="syl-module__head">
                <button type="button" aria-expanded={isOpen} aria-controls={bodyId} onClick={() => toggle(m)} disabled={searching}>
                  <span className="syl-module__num">{m + 1}</span>
                  <span className="syl-module__name">
                    <Highlight text={module.name} words={words} />
                  </span>
                  <span className="syl-module__count">
                    {searching ? `${classes.length} of ${module.classes.length}` : module.classes.length} class{module.classes.length === 1 ? '' : 'es'}
                  </span>
                  {review && <span className="syl-page">p. {module.page}</span>}
                  <span className="syl-module__chevron" aria-hidden="true">
                    ▾
                  </span>
                </button>
              </h2>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    id={bodyId}
                    className="syl-module__body"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: reduced ? 0 : 0.2, ease: 'easeOut' }}
                  >
                    <ol className="syl-classes">
                      {classes.map(({ item, subtopics }) => (
                        <ClassRow
                          key={item.number}
                          item={item}
                          subtopics={subtopics}
                          words={words}
                          lessonId={links.get(item.cls.name)}
                          search={search}
                          review={review}
                        />
                      ))}
                    </ol>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          );
        })}
        {searching && matchCount === 0 && <p className="syl-empty">No class or topic matches “{query}”.</p>}
      </div>
    </div>
  );
}

interface ClassRowProps {
  item: IndexedClass;
  subtopics: number[];
  words: string[];
  lessonId: string | undefined;
  search: string;
  review: boolean;
}

function ClassRow({ item, subtopics, words, lessonId, search, review }: ClassRowProps) {
  const { cls, number } = item;
  const master = cls.name.includes(MASTER);
  const name = master ? cls.name.replace(MASTER, '').replace(/\s{2,}/g, ' ').trim() : cls.name;
  return (
    <li className="syl-class" value={number}>
      <div className="syl-class__head">
        {/* The number sits inside the name's text, so a long name wraps after it instead of
            the whole name moving to the next line on a phone. */}
        <span className="syl-class__name">
          <span className="syl-class__num" aria-hidden="true">
            {number}.{' '}
          </span>
          <Highlight text={name} words={words} />
        </span>
        {master && (
          <span className="syl-master" title="Master Class">
            <span aria-hidden="true">★</span> <span>Master Class</span>
          </span>
        )}
        {lessonId && (
          <Link className="syl-app-link" to={`/lesson/${lessonId}/1${search}`}>
            In this app →
          </Link>
        )}
        {review && <span className="syl-page">p. {cls.page}</span>}
      </div>
      {subtopics.length > 0 && (
        <ul className="syl-topics">
          {subtopics.map((k) => (
            <li key={k} className="syl-topic">
              <Highlight text={cls.subtopics[k] ?? ''} words={words} />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** The text with every occurrence of the search words wrapped in <mark> (case and accents ignored). */
function Highlight({ text, words }: { text: string; words: string[] }): ReactNode {
  if (words.length === 0) return text;
  const lower = normalize(text);
  // Mark the character ranges covered by any word, then cut the ORIGINAL text at those ranges.
  const marked = new Array<boolean>(text.length).fill(false);
  for (const word of words) {
    for (let at = lower.indexOf(word); at !== -1; at = lower.indexOf(word, at + 1)) {
      for (let i = at; i < at + word.length && i < text.length; i++) marked[i] = true;
    }
  }
  const parts: ReactNode[] = [];
  let start = 0;
  for (let i = 1; i <= text.length; i++) {
    if (i === text.length || marked[i] !== marked[start]) {
      const piece = text.slice(start, i);
      parts.push(marked[start] ? <mark key={start}>{piece}</mark> : piece);
      start = i;
    }
  }
  return <>{parts}</>;
}
