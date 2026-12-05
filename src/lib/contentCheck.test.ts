// The content check passes on every lesson (Classes 0–6.5 were split into points in Phase 98).
import { describe, expect, it } from 'vitest';
import type { Lesson } from '../types/lesson';
import { contentProblems } from './contentCheck';

const lessons = Object.values(import.meta.glob<Lesson>('../lessons/*.json', { eager: true, import: 'default' }));

describe('content check', () => {
  it.each(lessons.map((l) => [l.id, l] as const))('%s: intro ≤ 120, answer / extra items ≤ 220 characters', (_id, lesson) => {
    expect(contentProblems(lesson)).toEqual([]);
  });
  it('finds a long intro and a long extra item', () => {
    const step = { id: 's', title: 't', tag: 'X', source: { page: 1 }, notes: ['a'], intro: 'x'.repeat(121), extra: [{ text: 'y'.repeat(221), kind: 'watch' as const }], diagram: { type: 'none' } };
    const lesson = { sections: [{ steps: [step] }] } as unknown as Lesson;
    expect(contentProblems(lesson)).toEqual(['s: intro has 121 characters (at most 120)', 's: extra[0] has 221 characters (at most 220)']);
  });
});
