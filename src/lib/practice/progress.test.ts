import { describe, expect, it } from 'vitest';
import { dueForReview, EMPTY_PRACTICE, mergePractice, progressOf, recordAnswer, streakLength } from './progress';

const at = (s: string) => new Date(`${s}T10:00:00`);

describe('practice progress', () => {
  it('wrong → review tomorrow; later correct → 3 days; solved stays solved', () => {
    let d = recordAnswer(EMPTY_PRACTICE, 'q1', false, at('2026-12-01'));
    expect(progressOf(d, 'q1')).toMatchObject({ status: 'wrong', attempts: 1, review: { due: '2026-12-02', interval: 1 } });
    expect(dueForReview(d, ['q1'], at('2026-12-01'))).toEqual([]);
    expect(dueForReview(d, ['q1'], at('2026-12-02'))).toEqual(['q1']);
    d = recordAnswer(d, 'q1', true, at('2026-12-02'));
    expect(progressOf(d, 'q1')).toMatchObject({ status: 'solved', attempts: 2, review: { due: '2026-12-05', interval: 3 } });
    d = recordAnswer(d, 'q1', false, at('2026-12-05'));
    expect(progressOf(d, 'q1').status).toBe('solved');
  });
  it('streak: days in a row with a correct answer', () => {
    let d = recordAnswer(EMPTY_PRACTICE, 'a', true, at('2026-12-01'));
    d = recordAnswer(d, 'b', true, at('2026-12-02'));
    d = recordAnswer(d, 'c', true, at('2026-12-03'));
    expect(streakLength(d, at('2026-12-03'))).toBe(3);
    expect(streakLength(d, at('2026-12-04'))).toBe(3);
    expect(streakLength(d, at('2026-12-05'))).toBe(0);
  });
  it('merging a backup keeps the further-along record', () => {
    const a = recordAnswer(EMPTY_PRACTICE, 'q', false, at('2026-12-01'));
    const b = recordAnswer(EMPTY_PRACTICE, 'q', true, at('2026-12-01'));
    expect(progressOf(mergePractice(a, b), 'q').status).toBe('solved');
  });
});
