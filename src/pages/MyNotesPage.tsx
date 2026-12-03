// #/my: the student's own space (docs/MY_NOTES.md). Tabs:
//   Notes      every note in course order (then free pages, then notes whose step was removed);
//              search, tag filter, sort; "+ New page"
//   Bookmarks  bookmarked steps by lesson
//   Review     due today, coming up, all: Open step / Reviewed ✓ / Still unclear (1 → 3 → 7 → 14 → 30
//              days); "I have a doubt" also offers "Ask Satya AI"
//   Export     Markdown download, print / PDF, JSON backup and import (merge)
// "Your notes are saved only in this browser on this device." Nothing is sent anywhere.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { NoteCard, UndoToast } from '../components/user/NoteCard';
import { NoteView, PencilIcon } from '../components/user/NoteView';
import { APP_NAME, ASSISTANT_NAME } from '../config';
import { createNote } from '../user/actions';
import { useUser } from '../user/context';
import { backupJson, download, groupNotes, notesToMarkdown } from '../user/exportNotes';
import {
  allTags, changedSinceBackup, isDue, isEmptyNote, mergeUserData, noteMatches, notesForStep, parseUserData, REVIEW_REASONS, reviewed,
  setMark, stillUnclear, today, type Note, type Review,
} from '../user/model';
import { lessonOfKey, resolveStepKey } from '../user/stepRefs';
import { useUndoDelete } from '../user/useUndoDelete';
import { getPractice, mergePractice, parsePractice, updatePractice } from '../lib/practice/progress';

type Tab = 'notes' | 'bookmarks' | 'review' | 'export';
const TABS: { id: Tab; label: string }[] = [
  { id: 'notes', label: 'Notes' },
  { id: 'bookmarks', label: 'Bookmarks' },
  { id: 'review', label: 'Review' },
  { id: 'export', label: 'Export' },
];

export default function MyNotesPage() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find((t) => t.id === params.get('tab'))?.id ?? 'notes') as Tab;
  const { data, saveError } = useUser();
  const due = Object.values(data.marks).filter((m) => m.review && isDue(m.review, today())).length;

  useEffect(() => {
    document.title = `My Notes · ${APP_NAME}`;
    return () => {
      document.title = APP_NAME;
    };
  }, []);

  return (
    <div className="my">
      <h1 className="my__title">
        <PencilIcon /> My Notes
      </h1>
      <p className="yn-private">Your notes are saved only in this browser on this device. Use Export to keep a backup.</p>
      {saveError === 'full' && (
        <p className="pg-error" role="alert">
          This browser's storage is full, so your last change could not be saved. Download a backup (Export tab), then delete
          notes you no longer need.
        </p>
      )}
      <div className="my-tabs" role="tablist" aria-label="My Notes">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`my-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`my-panel-${t.id}`}
            className={`my-tab${tab === t.id ? ' is-active' : ''}`}
            onClick={() => setParams(t.id === 'notes' ? {} : { tab: t.id }, { replace: true })}
          >
            {t.label}
            {t.id === 'review' && due > 0 && <span className="my-badge">{due}</span>}
          </button>
        ))}
      </div>
      <div className="my-panel" role="tabpanel" id={`my-panel-${tab}`} aria-labelledby={`my-tab-${tab}`}>
        {tab === 'notes' && <NotesTab />}
        {tab === 'bookmarks' && <BookmarksTab />}
        {tab === 'review' && <ReviewTab />}
        {tab === 'export' && <ExportTab />}
      </div>
    </div>
  );
}

// ---------- Notes ----------

function NotesTab() {
  const { data, update } = useUser();
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<string | null>(null);
  const [sort, setSort] = useState<'course' | 'edited'>('course');
  const [editing, setEditing] = useState<string | null>(null);
  const { deleted, remove, undo } = useUndoDelete();
  const tags = allTags(data);
  const shown = data.notes.filter((n) => noteMatches(n, query) && (!tag || n.tags.includes(tag)));
  const groups = sort === 'course' ? groupNotes(shown) : [{ title: 'Last edited first', kind: 'lesson' as const, notes: [...shown].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) }];

  const finish = (id: string) => {
    update((d) => {
      const n = d.notes.find((x) => x.id === id);
      return n && isEmptyNote(n) ? { ...d, notes: d.notes.filter((x) => x.id !== id) } : d;
    });
    setEditing(null);
  };

  return (
    <div>
      <div className="my-tools">
        <label className="my-search">
          <span className="sr-only">Search my notes</span>
          <input type="search" placeholder="Search titles, notes, quotes, tags…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <label className="my-sort">
          <span>Sort</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as 'course' | 'edited')}>
            <option value="course">Course order</option>
            <option value="edited">Last edited</option>
          </select>
        </label>
        <button
          type="button"
          className="yn-btn is-primary"
          onClick={() => {
            let id = '';
            update((d) => {
              const r = createNote(d, { title: 'New page' });
              id = r.note.id;
              return r.data;
            });
            setEditing(id);
          }}
        >
          + New page
        </button>
      </div>
      {tags.length > 0 && (
        <p className="my-tagfilter" aria-label="Filter by tag">
          {tags.map((t) => (
            <button key={t} type="button" className={`yn-tag is-filter${tag === t ? ' is-on' : ''}`} aria-pressed={tag === t} onClick={() => setTag(tag === t ? null : t)}>
              #{t}
            </button>
          ))}
        </p>
      )}
      {data.notes.length === 0 && (
        <p className="pg-muted">
          No notes yet. On any step, press <strong>✎ My notes</strong> (or the <kbd>n</kbd> key), or select a line of the lesson → "Add to my notes".
        </p>
      )}
      {data.notes.length > 0 && shown.length === 0 && <p className="pg-muted">No notes match.</p>}
      {groups.map((g) => (
        <section key={g.title} className="my-group">
          <h2 className="my-group__title">{g.title}</h2>
          {g.notes.map((n) => (
            <NoteCard
              key={n.id}
              note={n}
              editing={editing === n.id}
              onEdit={() => setEditing(n.id)}
              onDone={() => finish(n.id)}
              onDelete={() => {
                remove(n);
                setEditing(null);
              }}
              heading={<NoteStep note={n} />}
            />
          ))}
        </section>
      ))}
      {deleted && <UndoToast onUndo={undo} />}
    </div>
  );
}

function NoteStep({ note }: { note: Note }) {
  if (!note.stepKey) return <span className="yn-step">Free page</span>;
  const ref = resolveStepKey(note.stepKey);
  if (!ref) return <span className="yn-step">A step of {lessonOfKey(note.stepKey).lessonId} that was removed</span>;
  return (
    <span className="yn-step">
      {ref.label} · {ref.step.title} · <Link to={ref.path}>Open step</Link>
    </span>
  );
}

// ---------- Bookmarks ----------

function BookmarksTab() {
  const { data } = useUser();
  const refs = Object.entries(data.marks)
    .filter(([, m]) => m.bookmarked)
    .map(([k]) => ({ key: k, ref: resolveStepKey(k) }))
    .sort((a, b) => (a.ref ? a.ref.lessonIndex * 10_000 + a.ref.number : Infinity) - (b.ref ? b.ref.lessonIndex * 10_000 + b.ref.number : Infinity));
  if (refs.length === 0) return <p className="pg-muted">No bookmarks yet. Press ☆ Bookmark (or the <kbd>b</kbd> key) on any step.</p>;
  const lessons = [...new Set(refs.map((r) => (r.ref ? `Class ${r.ref.classNumber} · ${r.ref.lessonTitle}` : 'Removed steps')))];
  return (
    <div>
      {lessons.map((title) => (
        <section key={title} className="my-group">
          <h2 className="my-group__title">{title}</h2>
          <ul className="my-list">
            {refs
              .filter((r) => (r.ref ? `Class ${r.ref.classNumber} · ${r.ref.lessonTitle}` : 'Removed steps') === title)
              .map(({ key, ref }) => (
                <li key={key} className="my-item">
                  <span className="my-item__star" aria-hidden="true">
                    ★
                  </span>
                  {ref ? (
                    <div>
                      <p className="my-item__title">
                        Step {ref.number} · {ref.step.title}
                      </p>
                      {ref.step.intro && <p className="my-item__intro">{ref.step.intro}</p>}
                      <Link to={ref.path} className="yn-btn is-quiet">
                        Open
                      </Link>
                    </div>
                  ) : (
                    <p className="pg-muted">This step was removed from the lesson.</p>
                  )}
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

// ---------- Review ----------

function ReviewTab() {
  const { data, update } = useUser();
  const day = today();
  const items = Object.entries(data.marks)
    .filter((e): e is [string, { bookmarked: boolean; review: Review }] => e[1].review !== undefined)
    .map(([key, m]) => ({ key, review: m.review, ref: resolveStepKey(key) }))
    .sort((a, b) => a.review.due.localeCompare(b.review.due));
  const dueNow = items.filter((i) => isDue(i.review, day));
  const coming = items.filter((i) => !isDue(i.review, day));
  if (items.length === 0) return <p className="pg-muted">Nothing to review. On any step, press ⟳ Review → "Revise later", "I have a doubt" or "Important for exams".</p>;

  const act = (key: string, f: (r: Review, on: string) => Review) => update((d) => setMark(d, key, (m) => (m.review ? { ...m, review: f(m.review, day) } : m)));

  return (
    <div>
      <section className="my-group">
        <h2 className="my-group__title">Due today ({dueNow.length})</h2>
        {dueNow.length === 0 ? <p className="pg-muted">Nothing due today.</p> : <ul className="my-list">{dueNow.map((i) => <ReviewItem key={i.key} k={i.key} review={i.review} reference={i.ref} act={act} />)}</ul>}
      </section>
      {coming.length > 0 && (
        <section className="my-group">
          <h2 className="my-group__title">Coming up</h2>
          <ul className="my-list">
            {coming.map((i) => (
              <ReviewItem key={i.key} k={i.key} review={i.review} reference={i.ref} act={act} />
            ))}
          </ul>
        </section>
      )}
      <p className="pg-muted">
        Reviews come back after 1, 3, 7, 14 and then every 30 days; "Still unclear" brings it back tomorrow. All in review: {items.length}.
      </p>
    </div>
  );
}

interface ReviewItemProps {
  k: string;
  review: Review;
  reference: ReturnType<typeof resolveStepKey>;
  act: (key: string, f: (r: Review, on: string) => Review) => void;
}

function ReviewItem({ k, review, reference: ref, act }: ReviewItemProps) {
  const { data } = useUser();
  const day = today();
  return (
    <li className="my-item is-review">
      <div className="my-item__main">
        <p className="my-item__title">
          {ref ? `${ref.label} · ${ref.step.title}` : 'A removed step'}{' '}
          <span className={`my-chip is-${review.reason}`}>{REVIEW_REASONS[review.reason].chip}</span>
        </p>
        <p className="my-item__due">{isDue(review, day) ? 'Due today' : `Next review: ${formatDay(review.due)}`}</p>
        {notesForStep(data, k)
          .slice(0, 2)
          .map((n) => (
            <div key={n.id} className="yn-card is-compact">
              <NoteView note={n} />
            </div>
          ))}
        <p className="my-item__buttons">
          {ref && (
            <Link to={ref.path} className="yn-btn is-quiet">
              Open step
            </Link>
          )}
          <button type="button" className="yn-btn is-primary" onClick={() => act(k, reviewed)}>
            Reviewed ✓
          </button>
          <button type="button" className="yn-btn" onClick={() => act(k, stillUnclear)}>
            Still unclear
          </button>
          {review.reason === 'doubt' && ref && (
            <Link to={`${ref.path}?ask=doubt`} className="yn-btn">
              Ask {ASSISTANT_NAME}
            </Link>
          )}
        </p>
      </div>
    </li>
  );
}

const formatDay = (d: string) => {
  const [y, m, day] = d.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, day).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
};

// ---------- Export ----------

const siteUrl = () => `${window.location.origin}${window.location.pathname}`;

function ExportTab() {
  const { data, update } = useUser();
  const [message, setMessage] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const stamp = today();
  const changed = changedSinceBackup(data);
  const markdown = useMemo(() => notesToMarkdown(data, siteUrl()), [data]);

  const backup = () => {
    const at = new Date().toISOString();
    const next = { ...data, settings: { ...data.settings, lastBackupAt: at } };
    download(`dsa-notebook-notes-${stamp}.json`, backupJson(next, getPractice()), 'application/json');
    update(() => next);
    setMessage('Backup downloaded. Keep the file somewhere safe (Drive, email to yourself…).');
  };

  const importFile = async (f: File) => {
    try {
      const raw: unknown = JSON.parse(await f.text());
      const parsed = parseUserData(raw);
      // practice progress travels in the same backup file
      const practice = typeof raw === 'object' && raw !== null && 'practice' in raw ? parsePractice((raw as { practice: unknown }).practice) : null;
      if (practice) updatePractice((d) => mergePractice(d, practice));
      if (!parsed) {
        setMessage("That file isn't a DSA Notebook backup.");
        return;
      }
      let result = { added: 0, updated: 0 };
      update((d) => {
        const r = mergeUserData(d, parsed);
        result = r;
        return r.data;
      });
      setMessage(`Imported: ${result.added} new note${result.added === 1 ? '' : 's'}, ${result.updated} updated. Nothing was deleted.`);
    } catch {
      setMessage("That file couldn't be read.");
    }
  };

  return (
    <div className="my-export">
      <section className="my-group">
        <h2 className="my-group__title">Download</h2>
        <p>
          <button type="button" className="yn-btn is-primary" onClick={() => download(`my-dsa-notes-${stamp}.md`, markdown, 'text/markdown')}>
            Download my notes as Markdown
          </button>{' '}
          <button type="button" className="yn-btn" onClick={() => window.print()}>
            Print / save as PDF
          </button>
        </p>
      </section>
      <section className="my-group">
        <h2 className="my-group__title">Backup</h2>
        <p>
          Browser storage can be cleared, so keep a backup file.
          {data.settings.lastBackupAt
            ? ` Last backup: ${new Date(data.settings.lastBackupAt).toLocaleDateString()}${changed ? ` (${changed} note${changed === 1 ? '' : 's'} changed since)` : ''}.`
            : ' No backup yet.'}
        </p>
        <p>
          <button type="button" className="yn-btn is-primary" onClick={backup}>
            Export backup (.json)
          </button>{' '}
          <button type="button" className="yn-btn" onClick={() => file.current?.click()}>
            Import backup
          </button>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importFile(f);
              e.target.value = '';
            }}
          />
        </p>
        <p className="pg-muted">Import adds the backup's notes to yours: for the same note, the newer version wins. Nothing is deleted.</p>
      </section>
      {message && (
        <p className="yn-private" role="status">
          {message}
        </p>
      )}
      <PrintView />
    </div>
  );
}

/** Only for printing: every note, one class per page, in the notebook style. */
function PrintView() {
  const { data } = useUser();
  return (
    <div className="print-notes" aria-hidden="true">
      <h1>My notes · {APP_NAME}</h1>
      <p>My own notes (not the mentor's), printed {new Date().toLocaleDateString()}.</p>
      {groupNotes(data.notes).map((g) => (
        <section key={g.title} className="print-notes__class">
          <h2>{g.title}</h2>
          {g.notes.map((n) => {
            const ref = n.stepKey ? resolveStepKey(n.stepKey) : null;
            return (
              <article key={n.id} className="print-notes__note">
                <h3>{ref ? `Step ${ref.number} · ${ref.step.title}` : n.stepKey ? 'A step that was removed from the lesson' : n.title || 'Page'}</h3>
                {/* a free page's title is already the heading */}
                <NoteView note={!ref && !n.stepKey ? { ...n, title: undefined } : n} />
              </article>
            );
          })}
        </section>
      ))}
    </div>
  );
}
