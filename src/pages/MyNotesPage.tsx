// #/my: the student's own space (docs/MY_NOTES.md). Tabs:
//   Notes      every note in course order (then free pages, then notes whose step was removed);
//              search, tag filter, sort; "+ New page"
//   Bookmarks  bookmarked steps by lesson
//   Review     due today, coming up, all: Open step / Reviewed ✓ / Still unclear (1 → 3 → 7 → 14 → 30
//              days); "I have a doubt" also offers "Ask Satya AI"
//   Export     Markdown download, print / PDF, JSON backup and import (merge)
// "Your notes are saved only in this browser on this device." Nothing is sent anywhere.

import helpText from '../data/help-text.json';
import { Help } from '../components/layout/Help';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { UndoToast } from '../components/user/NoteCard';
import { NoteEditor } from '../components/user/NoteEditor';
import { openAsk } from '../components/assistant/assistantBus';
import { useScreenTop } from '../lib/useScreenTop';
import { NoteView } from '../components/user/NoteView';
import { APP_NAME, ASSISTANT_NAME } from '../config';
import { createNote } from '../user/actions';
import { useUser } from '../user/context';
import { backupJson, download, groupNotes, notesToMarkdown } from '../user/exportNotes';
import {
  allTags, changedSinceBackup, isDue, mergeUserData, newReview, noteMatches, notesForStep, parseUserData, REVIEW_REASONS, reviewed,
  setMark, stillUnclear, today, type Note, type Review,
} from '../user/model';
import { resolveStepKey } from '../user/stepRefs';
import { useUndoDelete } from '../user/useUndoDelete';
import { getPractice, mergePractice, parsePractice, updatePractice } from '../lib/practice/progress';

type Folder = 'all' | 'bookmarks' | 'review' | 'highlights' | 'export';
const FOLDER_OF_TAB: Record<string, Folder> = { notes: 'all', bookmarks: 'bookmarks', review: 'review', highlights: 'highlights', export: 'export' };

/**
 * #/my (docs/PAGES_V2_5.md section 4): three columns on one screen.
 *   Left    + New note, the folders (All notes · Bookmarks · Review queue · Highlights from steps,
 *           with counts), tags, by class, "Saved only on this device. Export to keep a backup."
 *   Middle  search and sort, the note cards (or the bookmarks / the review queue / Export)
 *   Right   the selected note: Write | Preview, the linked step, the quoted line from the notes,
 *           the body and tags; ↻ Review, ✦ Quiz me, Export: Markdown · PDF
 * Everything stays in this browser on this device; nothing is ever sent.
 */
export default function MyNotesPage() {
  const [params, setParams] = useSearchParams();
  const folder: Folder = FOLDER_OF_TAB[params.get('tab') ?? 'notes'] ?? 'all';
  const { data, update, saveError } = useUser();
  const pageRef = useRef<HTMLDivElement>(null);
  useScreenTop(pageRef);
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<string | null>(null);
  const [cls, setCls] = useState<number | null>(null);
  const [sort, setSort] = useState<'course' | 'edited'>('course');
  const [selected, setSelected] = useState<string | null>(null);
  const { deleted, remove, undo } = useUndoDelete();

  useEffect(() => {
    document.title = `My Notes · ${APP_NAME}`;
    return () => {
      document.title = APP_NAME;
    };
  }, []);

  const day = today();
  const bookmarks = Object.values(data.marks).filter((m) => m.bookmarked).length;
  const reviews = Object.values(data.marks).filter((m) => m.review).length;
  const highlights = data.notes.filter((n) => n.quotes.length > 0).length;
  const due = Object.values(data.marks).filter((m) => m.review && isDue(m.review, day)).length;
  const tags = allTags(data);
  const classOf = (n: Note) => (n.stepKey ? (resolveStepKey(n.stepKey)?.classNumber ?? null) : null);
  const classes = [...new Set(data.notes.map(classOf).filter((c): c is number => c !== null))].sort((x, y) => x - y);
  const shown = data.notes.filter((n) => noteMatches(n, query) && (!tag || n.tags.includes(tag)) && (cls === null || classOf(n) === cls) && (folder !== 'highlights' || n.quotes.length > 0));
  const ordered = sort === 'course' ? groupNotes(shown).flatMap((g) => g.notes) : [...shown].sort((x, y) => y.updatedAt.localeCompare(x.updatedAt));
  const current = data.notes.find((n) => n.id === selected) ?? ordered[0] ?? null;
  const go = (f: Folder) => setParams(f === 'all' ? {} : { tab: f }, { replace: true });

  const newNote = () => {
    let id = '';
    update((d) => {
      const r = createNote(d, { title: 'New note' });
      id = r.note.id;
      return r.data;
    });
    setSelected(id);
    go('all');
  };

  const folderBtn = (f: Folder, label: string, icon: string, count: number) => (
    <button type="button" className={`nt2-folder${folder === f ? ' is-on' : ''}`} aria-pressed={folder === f} onClick={() => go(f)}>
      <span className="nt2-folder__icon" aria-hidden="true">
        {icon}
      </span>
      <span className="nt2-folder__label">{label}</span>
      <span className="nt2-folder__n">{count}</span>
    </button>
  );

  return (
    <div ref={pageRef} className="nt2">
      {/* ---------- left ---------- */}
      <aside className="nt2-left" aria-label="Folders">
        <section className="pages-card nt2-box">
          <h1 className="nt2-h1">My Notes</h1>
          <p className="page-how">{helpText.pages.myNotes} <Help label="My Notes" text={helpText.features.myNotes} /></p>
          <button type="button" className="nt2-new" onClick={newNote}>
            + New note
          </button>
          <nav className="nt2-folders" aria-label="My Notes folders">
            {folderBtn('all', 'All notes', '✎', data.notes.length)}
            {folderBtn('bookmarks', 'Bookmarks', '☆', bookmarks)}
            {folderBtn('review', due ? `Review queue (${due} due)` : 'Review queue', '↻', reviews)}
            {folderBtn('highlights', 'Highlights from steps', '⌁', highlights)}
          </nav>
        </section>
        <section className="pages-card nt2-box nt2-filters">
          {tags.length > 0 && (
            <>
              <p className="nt2-label">TAGS</p>
              <p className="nt2-chips" aria-label="Filter by tag">
                {tags.map((t) => (
                  <button key={t} type="button" className={`nt2-chip${tag === t ? ' is-on' : ''}`} aria-pressed={tag === t} onClick={() => setTag(tag === t ? null : t)}>
                    #{t}
                  </button>
                ))}
              </p>
            </>
          )}
          {classes.length > 0 && (
            <>
              <p className="nt2-label">BY CLASS</p>
              <p className="nt2-chips" aria-label="Filter by class">
                {classes.map((c) => (
                  <button key={c} type="button" className={`nt2-chip is-box${cls === c ? ' is-on' : ''}`} aria-pressed={cls === c} onClick={() => setCls(cls === c ? null : c)}>
                    {c} · {data.notes.filter((n) => classOf(n) === c).length}
                  </button>
                ))}
              </p>
            </>
          )}
          <p className="nt2-private">
            🔒 Saved only on this device.{' '}
            <button type="button" className="nt2-linkbtn" onClick={() => go('export')}>
              Export
            </button>{' '}
            to keep a backup.
          </p>
        </section>
      </aside>

      {/* ---------- middle ---------- */}
      <section className="pages-card nt2-mid" aria-label={folder === 'export' ? 'Export' : folder === 'review' ? 'Review queue' : folder === 'bookmarks' ? 'Bookmarks' : 'Notes'}>
        {saveError === 'full' && (
          <p className="pg-error" role="alert">
            This browser&apos;s storage is full, so your last change could not be saved. Download a backup (Export), then delete notes you no longer need.
          </p>
        )}
        {(folder === 'all' || folder === 'highlights') && (
          <>
            <div className="nt2-tools">
              <input type="search" className="nt2-search" placeholder="Search my notes…" aria-label="Search my notes" value={query} onChange={(e) => setQuery(e.target.value)} />
              <select aria-label="Sort" className="nt2-sort" value={sort} onChange={(e) => setSort(e.target.value as 'course' | 'edited')}>
                <option value="course">Course order</option>
                <option value="edited">Last edited</option>
              </select>
            </div>
            <div className="nt2-list">
              {data.notes.length === 0 && (
                <p className="pg-muted">
                  No notes yet. On any step, press <strong>✎ My notes</strong> (or <kbd>Shift</kbd> + <kbd>N</kbd>), or select a line of the lesson → &quot;Add to my notes&quot;.
                </p>
              )}
              {data.notes.length > 0 && ordered.length === 0 && <p className="pg-muted">No notes match.</p>}
              {ordered.map((n) => (
                <NoteCardV25 key={n.id} note={n} on={current?.id === n.id} onPick={() => setSelected(n.id)} />
              ))}
            </div>
          </>
        )}
        {folder === 'bookmarks' && (
          <div className="nt2-list">
            <BookmarksTab />
          </div>
        )}
        {folder === 'review' && (
          <div className="nt2-list">
            <ReviewTab />
          </div>
        )}
        {folder === 'export' && (
          <div className="nt2-list">
            <ExportTab />
          </div>
        )}
      </section>

      {/* ---------- right: the editor ---------- */}
      <section className="pages-card nt2-editor" aria-label="The note">
        {current ? (
          <NoteEditorV25
            key={current.id}
            note={current}
            onDelete={() => {
              remove(current);
              setSelected(null);
            }}
            onDuplicate={() => {
              let id = '';
              update((d) => {
                const r = createNote(d, { stepKey: current.stepKey, title: `${current.title ?? 'Note'} (copy)`, body: current.body, tags: current.tags, quotes: current.quotes });
                id = r.note.id;
                return r.data;
              });
              setSelected(id);
            }}
          />
        ) : (
          <p className="nt2-empty">Pick a note to read or edit it here, or press + New note.</p>
        )}
      </section>
      {deleted && <UndoToast onUndo={undo} />}
    </div>
  );
}

/** "today", "yesterday", "3 days ago", else the date. */
function when(iso: string): string {
  // both as local dates (the note's time is stored in UTC)
  const days = Math.round((Date.parse(today()) - Date.parse(today(new Date(iso)))) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function NoteCardV25({ note, on, onPick }: { note: Note; on: boolean; onPick: () => void }) {
  const ref = note.stepKey ? resolveStepKey(note.stepKey) : null;
  const where = ref ? `CLASS ${ref.classNumber} · ${ref.lessonId.startsWith('practice:') ? 'PRACTICE' : `STEP ${ref.number}`}` : note.stepKey ? 'A REMOVED STEP' : 'FREE PAGE';
  const first = note.body.split('\n').find((l) => l.trim()) ?? note.quotes[0]?.text ?? '';
  return (
    <button type="button" className={`nt2-card${on ? ' is-on' : ''}`} aria-pressed={on} onClick={onPick}>
      <span className="nt2-card__top">
        <span className="nt2-card__where">{where}</span>
        <span className="nt2-card__when">{when(note.updatedAt)}</span>
      </span>
      <span className="nt2-card__title">{note.title || ref?.step.title || 'Untitled note'}</span>
      {first && <span className="nt2-card__first">{first.replace(/[*#`>-]/g, '').trim()}</span>}
      {note.tags.length > 0 && <span className="nt2-card__tags">{note.tags.map((t) => `#${t}`).join(' ')}</span>}
    </button>
  );
}

function NoteEditorV25({ note, onDelete, onDuplicate }: { note: Note; onDelete: () => void; onDuplicate: () => void }) {
  const { data, update } = useUser();
  const [mode, setMode] = useState<'write' | 'preview'>('write');
  const [menu, setMenu] = useState(false);
  const ref = note.stepKey ? resolveStepKey(note.stepKey) : null;
  const inReview = note.stepKey ? data.marks[note.stepKey]?.review !== undefined : false;
  const exportOne = (kind: 'md' | 'pdf') => {
    const one = { ...data, notes: [note] };
    if (kind === 'md') download(`note-${note.id}.md`, notesToMarkdown(one, `${window.location.origin}${window.location.pathname}`), 'text/markdown');
    else window.print();
  };
  return (
    <>
      <header className="nt2-editor__head">
        <div className="nt2-switch" role="tablist" aria-label="Write or preview">
          <button type="button" role="tab" aria-selected={mode === 'write'} className={mode === 'write' ? 'is-on' : ''} onClick={() => setMode('write')}>
            Write
          </button>
          <button type="button" role="tab" aria-selected={mode === 'preview'} className={mode === 'preview' ? 'is-on' : ''} onClick={() => setMode('preview')}>
            Preview
          </button>
        </div>
        <span className="nt2-gap" />
        <span className="nt2-saved">✓ Saved</span>
        <div className="nt2-menu">
          <button type="button" className="nt2-menu__btn" aria-expanded={menu} aria-label="More" onClick={() => setMenu((m) => !m)}>
            ⋯
          </button>
          {menu && (
            <div className="nt2-menu__list" role="menu">
              <button type="button" role="menuitem" onClick={() => (setMenu(false), onDuplicate())}>
                Duplicate
              </button>
              <button type="button" role="menuitem" onClick={() => (setMenu(false), exportOne('md'))}>
                Export this note
              </button>
              <button type="button" role="menuitem" className="is-danger" onClick={() => (setMenu(false), onDelete())}>
                Delete
              </button>
            </div>
          )}
        </div>
      </header>
      <div className="nt2-editor__body">
        {ref && (
          <div className="nt2-linked">
            <span className="nt2-linked__n" aria-hidden="true">
              {ref.classNumber}
            </span>
            <span className="nt2-linked__text">
              <span className="nt2-linked__small">Linked step · {ref.label}</span>
              <span className="nt2-linked__title">{ref.step.title}</span>
            </span>
            <Link to={ref.path} className="nt2-linked__open">
              Open →
            </Link>
          </div>
        )}
        {ref && ref.step.notes.length > 0 && note.quotes.some((q) => q.from === 'notes') && (
          <figure className="nt2-quote">
            <figcaption>QUOTED FROM THE NOTES · PAGE {ref.step.source.page}</figcaption>
            <div className="notes">
              {note.quotes
                .filter((q) => q.from === 'notes')
                .map((q, k) => (
                  <p key={k} className="notes__line">
                    {q.text}
                  </p>
                ))}
            </div>
          </figure>
        )}
        {mode === 'write' ? <NoteEditor note={note} onDone={() => setMode('preview')} onDelete={onDelete} /> : <NoteView note={note} />}
      </div>
      <footer className="nt2-editor__foot">
        {note.stepKey && (
          <button
            type="button"
            className="nt2-foot-btn"
            aria-pressed={inReview}
            onClick={() => update((d) => setMark(d, note.stepKey as string, (m) => (m.review ? m : { ...m, review: newReview('revise', today()) })))}
          >
            ↻ {inReview ? 'In review' : 'Review'}
          </button>
        )}
        {ref && !ref.lessonId.startsWith('practice:') && (
          <button
            type="button"
            className="nt2-foot-btn is-green"
            onClick={() =>
              openAsk({
                attachment: {},
                question: 'Quiz me on this step: ask me 3 short questions, one at a time.',
                about: { lessonId: ref.lessonId, stepNumber: ref.number, label: ref.label, chip: `${ref.label} · ${ref.step.title}`, conversation: ref.lessonId },
                mode: 'quiz',
              })
            }
          >
            ✦ Quiz me
          </button>
        )}
        <span className="nt2-gap" />
        <span className="nt2-export">
          Export:{' '}
          <button type="button" className="nt2-linkbtn" onClick={() => exportOne('md')}>
            Markdown
          </button>{' '}
          ·{' '}
          <button type="button" className="nt2-linkbtn" onClick={() => exportOne('pdf')}>
            PDF
          </button>
        </span>
      </footer>
    </>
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
