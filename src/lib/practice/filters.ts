// The practice list's filters live in the URL (?class=class-04&kind=code&status=new&skill=log&q=…),
// so a filtered list can be shared, and the question page can step through the same list.

import type { UserData } from '../../user/model';
import type { Question } from '../../types/practice';
import { type PracticeData, progressOf } from './progress';

export type StatusFilter = 'new' | 'solved' | 'wrong' | 'bookmarked';

export interface Filters {
  lesson?: string;
  level?: string;
  kind?: string;
  skill?: string;
  status?: StatusFilter;
  q?: string;
  /** "class-01/opt-6": questions based on this lesson step. */
  topic?: string;
  /** An explicit list (Quick 5, Review mistakes): comma-separated ids, in order. */
  list?: string[];
}

export function readFilters(p: URLSearchParams): Filters {
  const f: Filters = {};
  const get = (k: string) => p.get(k)?.trim() || undefined;
  f.lesson = get('class');
  f.level = get('level');
  f.kind = get('kind');
  f.skill = get('skill');
  const s = get('status');
  if (s === 'new' || s === 'solved' || s === 'wrong' || s === 'bookmarked') f.status = s;
  f.q = get('q');
  f.topic = get('topic');
  const list = get('list');
  if (list) f.list = list.split(',').filter(Boolean);
  return f;
}

export function writeFilters(f: Filters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.lesson) p.set('class', f.lesson);
  if (f.level) p.set('level', f.level);
  if (f.kind) p.set('kind', f.kind);
  if (f.skill) p.set('skill', f.skill);
  if (f.status) p.set('status', f.status);
  if (f.q) p.set('q', f.q);
  if (f.topic) p.set('topic', f.topic);
  if (f.list?.length) p.set('list', f.list.join(','));
  return p;
}

export const hasFilters = (f: Filters) => Object.values(f).some((v) => v !== undefined);

export const isBookmarked = (q: Question, user: UserData) => user.marks[`practice/${q.id}`]?.bookmarked === true;

export function applyFilters(all: Question[], lessonOf: Map<string, string>, f: Filters, practice: PracticeData, user: UserData): Question[] {
  if (f.list) {
    const byId = new Map(all.map((q) => [q.id, q]));
    return f.list.flatMap((id) => (byId.get(id) ? [byId.get(id) as Question] : []));
  }
  const words = (f.q ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  return all.filter((q) => {
    if (f.lesson && lessonOf.get(q.id) !== f.lesson) return false;
    if (f.level && q.level !== f.level) return false;
    if (f.kind && q.kind !== f.kind) return false;
    if (f.skill && !q.skills.includes(f.skill)) return false;
    if (f.topic && !q.topics.some((t) => `${t.lesson}/${t.step}` === f.topic)) return false;
    if (f.status === 'bookmarked' && !isBookmarked(q, user)) return false;
    if (f.status && f.status !== 'bookmarked' && progressOf(practice, q.id).status !== f.status) return false;
    if (words.length) {
      const text = `${q.title} ${q.prompt}`.toLowerCase();
      if (!words.every((w) => text.includes(w))) return false;
    }
    return true;
  });
}
