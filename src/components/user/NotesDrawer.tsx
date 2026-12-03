// "✎ My notes" for one step (docs/MY_NOTES.md): a side panel on desktop, a bottom sheet on phones.
// This step's notes, newest first, and "+ New note". Escape or × closes it (saving what was typed).

import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { createNote } from '../../user/actions';
import { useUser } from '../../user/context';
import { isEmptyNote, notesForStep } from '../../user/model';
import { useUndoDelete } from '../../user/useUndoDelete';
import { NoteCard, UndoToast } from './NoteCard';
import { PencilIcon } from './NoteView';

interface NotesDrawerProps {
  stepKey: string;
  /** "Class 1 · step 20 · Code: countFactorsOpt" */
  stepLabel: string;
  onClose: () => void;
}

export function NotesDrawer({ stepKey, stepLabel, onClose }: NotesDrawerProps) {
  const { data, update } = useUser();
  const notes = notesForStep(data, stepKey);
  // preview by default; "Edit" or "+ New note" opens the editor
  const [editing, setEditing] = useState<string | null>(null);
  const { deleted, remove, undo } = useUndoDelete();
  const closeRef = useRef<HTMLButtonElement>(null);
  // The step changed while the drawer is open: edit that step's newest note.
  const [shownFor, setShownFor] = useState(stepKey);
  if (shownFor !== stepKey) {
    setShownFor(stepKey);
    setEditing(null);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // A note left empty is not kept.
  const finish = (id: string) => {
    update((d) => {
      const n = d.notes.find((x) => x.id === id);
      return n && isEmptyNote(n) ? { ...d, notes: d.notes.filter((x) => x.id !== id) } : d;
    });
    setEditing(null);
  };

  const newNote = () => {
    let id = '';
    update((d) => {
      const r = createNote(d, { stepKey });
      id = r.note.id;
      return r.data;
    });
    setEditing(id);
  };

  return (
    <aside className="yn-drawer" role="dialog" aria-label={`My notes for ${stepLabel}`}>
      <header className="yn-drawer__head">
        <PencilIcon />
        <div className="yn-drawer__who">
          <h2 className="yn-drawer__title">My notes</h2>
          <p className="yn-drawer__step">{stepLabel}</p>
        </div>
        <button ref={closeRef} type="button" className="yn-drawer__close" onClick={onClose} aria-label="Close my notes">
          ×
        </button>
      </header>
      <div className="yn-drawer__body">
        <p className="yn-private">Your notes are saved only in this browser on this device.</p>
        <button type="button" className="yn-btn is-primary" onClick={newNote}>
          + New note
        </button>
        {notes.length === 0 && <p className="pg-muted">No notes on this step yet. Write one in your own words, or select text in the lesson → "Add to my notes".</p>}
        {notes.map((n) => (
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
          />
        ))}
        <p className="yn-drawer__all">
          <Link to="/my" onClick={onClose}>
            All my notes →
          </Link>
        </p>
      </div>
      {deleted && <UndoToast onUndo={undo} />}
    </aside>
  );
}
