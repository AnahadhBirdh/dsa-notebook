// A note in the "Your notes" style: shown as a preview, or edited in place.
import type { ReactNode } from 'react';
import type { Note } from '../../user/model';
import { NoteEditor } from './NoteEditor';
import { NoteView, PencilIcon } from './NoteView';

interface NoteCardProps {
  note: Note;
  editing: boolean;
  onEdit: () => void;
  onDone: () => void;
  onDelete: () => void;
  /** Something above the note (e.g. its step on the My Notes page). */
  heading?: ReactNode;
  onNavigate?: () => void;
}

export function NoteCard({ note, editing, onEdit, onDone, onDelete, heading, onNavigate }: NoteCardProps) {
  const when = new Date(note.updatedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <article className="yn-card">
      <header className="yn-card__head">
        <span className="yn-label">
          <PencilIcon /> Your notes
        </span>
        {heading}
        <span className="yn-when">edited {when}</span>
      </header>
      {editing ? (
        <NoteEditor note={note} onDone={onDone} onDelete={onDelete} autoFocus />
      ) : (
        <>
          <NoteView note={note} onNavigate={onNavigate} />
          <button type="button" className="yn-btn is-quiet" onClick={onEdit}>
            Edit
          </button>
        </>
      )}
    </article>
  );
}

export function UndoToast({ onUndo }: { onUndo: () => void }) {
  return (
    <div className="yn-toast" role="status">
      Note deleted.{' '}
      <button type="button" className="yn-btn is-primary" onClick={onUndo}>
        Undo
      </button>
    </div>
  );
}
