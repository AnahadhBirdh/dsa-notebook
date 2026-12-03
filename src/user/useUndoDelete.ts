// Delete with a 5-second "Undo" (docs/MY_NOTES.md).
import { useCallback, useEffect, useState } from 'react';
import { deleteNote, restoreNote } from './actions';
import { useUser } from './context';
import type { Note } from './model';

export const UNDO_MS = 5000;

export function useUndoDelete() {
  const { update } = useUser();
  const [deleted, setDeleted] = useState<Note | null>(null);

  useEffect(() => {
    if (!deleted) return;
    const timer = setTimeout(() => setDeleted(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [deleted]);

  const remove = useCallback(
    (note: Note) => {
      update((d) => deleteNote(d, note.id));
      setDeleted(note);
    },
    [update],
  );

  const undo = useCallback(() => {
    if (deleted) update((d) => restoreNote(d, deleted));
    setDeleted(null);
  }, [deleted, update]);

  return { deleted, remove, undo };
}
