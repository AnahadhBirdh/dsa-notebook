// Changes to the student's notes, as pure functions (UserData in → UserData out).
import { newId, notesForStep, setMark, type Note, type Quote, type UserData } from './model';

const now = () => new Date().toISOString();

export function createNote(data: UserData, fields: Partial<Note> = {}): { data: UserData; note: Note } {
  const t = now();
  const note: Note = { id: newId(), body: '', quotes: [], tags: [], createdAt: t, updatedAt: t, ...fields };
  return { data: { ...data, notes: [...data.notes, note] }, note };
}

/** Saves the fields that changed (and only then moves updatedAt). */
export function updateNote(data: UserData, id: string, fields: Partial<Pick<Note, 'title' | 'body' | 'tags' | 'quotes'>>): UserData {
  return {
    ...data,
    notes: data.notes.map((n) => {
      if (n.id !== id) return n;
      const next = { ...n, ...fields };
      if (JSON.stringify([next.title ?? '', next.body, next.tags, next.quotes]) === JSON.stringify([n.title ?? '', n.body, n.tags, n.quotes])) return n;
      return { ...next, updatedAt: now() };
    }),
  };
}

export function deleteNote(data: UserData, id: string): UserData {
  return { ...data, notes: data.notes.filter((n) => n.id !== id) };
}

/** Undo a delete: puts the note back as it was. */
export function restoreNote(data: UserData, note: Note): UserData {
  return data.notes.some((n) => n.id === note.id) ? data : { ...data, notes: [...data.notes, note] };
}

/**
 * Saves a quote (from the notes, the code, the guide or Notebook AI) into the step's newest note, or a
 * new note if the step has none. A quote without a step goes to a free page.
 */
export function addQuote(data: UserData, quote: Quote, freePageTitle = 'Saved answers'): { data: UserData; noteId: string } {
  const target = quote.stepKey ? notesForStep(data, quote.stepKey)[0] : data.notes.find((n) => !n.stepKey && n.title === freePageTitle);
  if (target) {
    return { data: updateNote(data, target.id, { quotes: [...target.quotes, quote] }), noteId: target.id };
  }
  const created = createNote(data, quote.stepKey ? { stepKey: quote.stepKey, quotes: [quote] } : { title: freePageTitle, quotes: [quote] });
  return { data: created.data, noteId: created.note.id };
}

export function toggleBookmark(data: UserData, key: string): UserData {
  return setMark(data, key, (m) => ({ ...m, bookmarked: !m.bookmarked }));
}
