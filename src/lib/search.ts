// "Search the notes": a client-side search over every step of every lesson, used when the AI
// cannot answer and as its own tab in the Ask panel (docs/AI_ASSISTANT.md, "Fallback").
//
// Fields: title, intro, notes, and "other" (extra, the diagram's `say` narration, code).
// Query: lower-case, split into words, common English words dropped.
// Score: (query words found in the title) × 3 + intro × 2 + notes × 2 + other × 1.
// Ties: lesson order, then step order.
//
// Matching details (so code-like questions work):
//   - spaces around symbols are ignored on both sides: "i*i <= N" matches "i * i<=N"
//   - × ≤ ≥ count as * <= >=
//   - a plain word matches at the start of a word ("log" finds "log N" and "logarithm"); a
//     one-letter word must be a whole word; a trailing plural "s" is ignored ("factors" → "factor")

import type { Lesson } from '../types/lesson';
import { flattenSteps } from './steps';

export interface SearchDoc {
  lessonId: string;
  classNumber: number;
  lessonIndex: number;
  stepNumber: number;
  title: string;
  /** Lines of each field, as written (for snippets). */
  intro: string[];
  notes: string[];
  other: string[];
  /** The same fields, normalised, joined (for matching). */
  norm: { title: string; intro: string; notes: string; other: string };
}

export interface SearchHit {
  lessonId: string;
  classNumber: number;
  stepNumber: number;
  title: string;
  /** One line from the step that matches the query (≤ 120 characters). */
  snippet: string;
  score: number;
}

const STOP_WORDS = new Set(
  (
    'a an the and or but if then else of to in on at by for with from into about as is are was were be been ' +
    'being am do does did doing have has had i me my we our you your he she it its they them their this that ' +
    'these those what which who whom whose why how when where can could should would will shall may might must ' +
    'not no yes so than too very just also there here please explain tell show give get want need know ' +
    'mean means meaning use used using one some any all each more most other such only own same ' +
    // words of a doubt, not of its topic ("why does this work?", "I don't understand")
    'work works working understand doubt simply'
  ).split(' '),
);

const WORD = /^[\p{L}\p{N}]+$/u;
const isWordChar = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}]/u.test(c);

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/×/g, '*')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/\s*([^\p{L}\p{N}\s])\s*/gu, '$1');
}

/** The words of a query, normalised, without common English words, each once. */
export function queryTokens(query: string): string[] {
  const tokens = normalize(query)
    .split(/\s+/)
    .map((t) => t.replace(/^["'“‘(]+|["'”’?.,!:;)]+$/g, ''))
    .filter((t) => t.length > 0)
    .filter((t) => !(WORD.test(t) && STOP_WORDS.has(t)))
    .map((t) => (WORD.test(t) && t.length > 3 && t.endsWith('s') && !t.endsWith('ss') ? t.slice(0, -1) : t));
  // A query of only common words (e.g. "i"): keep them rather than search for nothing.
  return [...new Set(tokens)];
}

export function fieldHas(text: string, token: string): boolean {
  if (!WORD.test(token)) return text.includes(token);
  for (let i = text.indexOf(token); i !== -1; i = text.indexOf(token, i + 1)) {
    if (isWordChar(text[i - 1])) continue;
    if (token.length === 1 && isWordChar(text[i + 1])) continue;
    return true;
  }
  return false;
}

/** Every string under a `say` key in a diagram (its narration lines). */
function sayLines(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) sayLines(item, out);
  } else if (typeof value === 'object' && value !== null) {
    for (const [key, v] of Object.entries(value)) {
      if (key === 'say' && typeof v === 'string') out.push(v);
      else sayLines(v, out);
    }
  }
  return out;
}

export function buildSearchIndex(lessons: readonly Lesson[]): SearchDoc[] {
  return lessons.flatMap((lesson, lessonIndex) =>
    flattenSteps(lesson).map(({ number, step }) => {
      const intro = step.intro ? [step.intro] : [];
      const other = [...(step.extra ?? []).map((x) => (typeof x === 'string' ? x : x.text)), ...sayLines(step.diagram), ...(step.code ? step.code.content.split('\n') : [])];
      return {
        lessonId: lesson.id,
        classNumber: lesson.classNumber,
        lessonIndex,
        stepNumber: number,
        title: step.title,
        intro,
        notes: step.notes,
        other,
        norm: {
          title: normalize(step.title),
          intro: normalize(intro.join('\n')),
          notes: normalize(step.notes.join('\n')),
          other: normalize(other.join('\n')),
        },
      };
    }),
  );
}

const count = (text: string, tokens: readonly string[]) => tokens.filter((t) => fieldHas(text, t)).length;

function snippet(doc: SearchDoc, tokens: readonly string[]): string {
  let best = '';
  let bestHits = 0;
  for (const line of [...doc.notes, ...doc.intro, ...doc.other]) {
    const hits = count(normalize(line), tokens);
    if (hits > bestHits) {
      best = line.trim();
      bestHits = hits;
    }
  }
  if (!best) return doc.notes[0] ?? doc.intro[0] ?? '';
  return best.length > 120 ? `${best.slice(0, 117)}…` : best;
}

/** The best `limit` steps for a query (none for an empty query). */
export function searchNotes(index: readonly SearchDoc[], query: string, limit = 5): SearchHit[] {
  const tokens = queryTokens(query);
  if (tokens.length === 0) return [];
  return index
    .map((doc) => ({
      doc,
      score:
        count(doc.norm.title, tokens) * 3 +
        count(doc.norm.intro, tokens) * 2 +
        count(doc.norm.notes, tokens) * 2 +
        count(doc.norm.other, tokens),
    }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.doc.lessonIndex - b.doc.lessonIndex || a.doc.stepNumber - b.doc.stepNumber)
    .slice(0, limit)
    .map(({ doc, score }) => ({
      lessonId: doc.lessonId,
      classNumber: doc.classNumber,
      stepNumber: doc.stepNumber,
      title: doc.title,
      snippet: snippet(doc, tokens),
      score,
    }));
}
