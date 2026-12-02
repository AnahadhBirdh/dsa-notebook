import { describe, expect, it } from 'vitest';
import type { Lesson } from '../types/lesson';
import { buildSearchIndex, fieldHas, normalize, queryTokens, searchNotes } from './search';

// The real lesson files (Vite's glob works in Vitest too).
const lessons = Object.values(import.meta.glob<Lesson>('../lessons/*.json', { eager: true, import: 'default' })).sort(
  (a, b) => a.classNumber - b.classNumber,
);
const index = buildSearchIndex(lessons);
const ids = (query: string, limit = 5) => searchNotes(index, query, limit).map((h) => `${h.lessonId}:${h.stepNumber}`);

describe('searchNotes on the real lessons', () => {
  it('"i*i <= N" puts Class 1 step 17 in the top 3', () => {
    expect(ids('i*i <= N', 3)).toContain('class-01:17');
  });

  it('"log" finds the Class 3 log steps', () => {
    const hits = searchNotes(index, 'log');
    expect(hits.length).toBe(5);
    for (const hit of hits) {
      expect(hit.lessonId).toBe('class-03');
      expect(hit.title.toLowerCase()).toContain('log');
    }
  });

  it('"dijkstra" finds Class 2 step 8', () => {
    expect(ids('dijkstra')[0]).toBe('class-02:8');
  });

  it('gives a snippet from the step', () => {
    const [hit] = searchNotes(index, 'dijkstra');
    expect(hit?.snippet.toLowerCase()).toContain('dijkstra');
    expect(hit!.snippet.length).toBeLessThanOrEqual(120);
  });

  it('empty or stop-word-only queries find nothing', () => {
    expect(searchNotes(index, '')).toEqual([]);
    expect(searchNotes(index, 'what is the')).toEqual([]);
  });
});

describe('matching rules', () => {
  it('normalises spaces around symbols and ×', () => {
    expect(normalize('i × i <= N')).toBe('i*i<=n');
  });

  it('drops common words and plural s', () => {
    expect(queryTokens('What are the factors of N?')).toEqual(['factor', 'n']);
  });

  it('words match at a word start; one letter must be a whole word', () => {
    expect(fieldHas('logarithm basics', 'log')).toBe(true);
    expect(fieldHas('catalog', 'log')).toBe(false);
    expect(fieldHas('in the loop', 'n')).toBe(false);
    expect(fieldHas('i&n/i', 'n')).toBe(true);
  });

  it('ties are broken by lesson order', () => {
    const tie = searchNotes(index, 'prime', 50);
    for (let k = 1; k < tie.length; k++) {
      const a = tie[k - 1]!;
      const b = tie[k]!;
      if (a.score === b.score) expect(a.classNumber * 1000 + a.stepNumber).toBeLessThan(b.classNumber * 1000 + b.stepNumber);
    }
  });
});
