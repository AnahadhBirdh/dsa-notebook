import { describe, expect, it } from 'vitest';
import { KEYS, SECTIONS, TOUR } from './content';

describe('feature guide content', () => {
  it('every tour stop says what it does and how to use it, with a real selector', () => {
    expect(new Set(TOUR.map((s) => s.id)).size).toBe(TOUR.length);
    for (const s of TOUR) {
      expect(s.does.length, s.id).toBeGreaterThan(30);
      expect(s.use.length, s.id).toBeGreaterThan(20);
      expect(s.target, s.id).toMatch(/^[.#a-z]/);
    }
  });
  it('every section has cards, and every shortcut the tour names is in the shortcut table', () => {
    for (const s of SECTIONS) expect(s.cards.length, s.id).toBeGreaterThanOrEqual(4);
    const keys = KEYS.map((k) => k.key);
    for (const s of TOUR) if (s.key) expect(keys.some((k) => k.includes(s.key!.split(' ')[0]!)), s.id).toBe(true);
  });
});
