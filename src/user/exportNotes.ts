// Export (docs/MY_NOTES.md): the student's notes as one Markdown file (grouped by class, with
// quotes and links back to the steps), and the JSON backup that "Import backup" merges back.

import { APP_NAME } from '../config';
import { type Note, type Quote, type UserData } from './model';
import { courseOrder, lessonOfKey, resolveStepKey } from './stepRefs';

const SOURCE: Record<Quote['from'], string> = { notes: 'From the notes', code: "From the notes' code", guide: 'From the guide', ai: 'AI answer: may contain mistakes' };

export interface NoteGroup {
  /** "Class 1 · Intro to Algorithms…", "Free pages", "Notes whose step was removed" */
  title: string;
  kind: 'lesson' | 'free' | 'removed';
  notes: Note[];
}

/** All notes in course order: by lesson and step, then free pages, then removed steps. */
export function groupNotes(notes: readonly Note[]): NoteGroup[] {
  const lessons = new Map<string, NoteGroup>();
  const free: Note[] = [];
  const removed: Note[] = [];
  const sorted = [...notes].sort((a, b) => courseOrder(a.stepKey) - courseOrder(b.stepKey) || b.updatedAt.localeCompare(a.updatedAt));
  for (const n of sorted) {
    if (!n.stepKey) {
      free.push(n);
      continue;
    }
    const ref = resolveStepKey(n.stepKey);
    if (!ref) {
      removed.push(n);
      continue;
    }
    const title = `Class ${ref.classNumber} · ${ref.lessonTitle}`;
    const g = lessons.get(ref.lessonId) ?? { title, kind: 'lesson' as const, notes: [] };
    g.notes.push(n);
    lessons.set(ref.lessonId, g);
  }
  return [
    ...lessons.values(),
    ...(free.length ? [{ title: 'Free pages', kind: 'free' as const, notes: free }] : []),
    ...(removed.length ? [{ title: 'Notes whose step was removed', kind: 'removed' as const, notes: removed }] : []),
  ];
}

const quoteMd = (q: Quote, siteUrl: string) => {
  const ref = q.stepKey ? resolveStepKey(q.stepKey) : null;
  const body = q.from === 'code' ? `\`\`\`cpp\n${q.text}\n\`\`\`` : q.text.split('\n').map((l) => `> ${l}`).join('\n');
  const where = ref ? ` · [${ref.label}](${siteUrl}#${ref.path})` : '';
  return `${body}\n\n_${SOURCE[q.from]}${where}_`;
};

export function notesToMarkdown(data: UserData, siteUrl: string, now = new Date()): string {
  const out: string[] = [`# My notes (${APP_NAME})`, '', `_Exported ${now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. These are my own notes, not the mentor's._`, ''];
  for (const g of groupNotes(data.notes)) {
    out.push(`## ${g.title}`, '');
    for (const n of g.notes) {
      const ref = n.stepKey ? resolveStepKey(n.stepKey) : null;
      const heading = ref ? `Step ${ref.number} · ${ref.step.title}` : n.title || (n.stepKey ? `${lessonOfKey(n.stepKey).lessonId} (step removed)` : 'Untitled page');
      out.push(`### ${heading}`);
      if (ref) out.push(`[Open the step](${siteUrl}#${ref.path})`);
      if (ref && n.title) out.push(`**${n.title}**`);
      out.push('');
      for (const q of n.quotes) out.push(quoteMd(q, siteUrl), '');
      if (n.body.trim()) out.push(n.body.trim(), '');
      if (n.tags.length) out.push(n.tags.map((t) => `#${t}`).join(' '), '');
    }
  }
  if (data.notes.length === 0) out.push('_No notes yet._');
  return `${out.join('\n').trim()}\n`;
}

/** The JSON backup: My Notes data, plus practice progress (docs/PRACTICE.md) under "practice". */
export function backupJson(data: UserData, practice?: unknown): string {
  return JSON.stringify(practice === undefined ? data : { ...data, practice }, null, 2);
}

/** Starts a download of a text file. */
export function download(filename: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
