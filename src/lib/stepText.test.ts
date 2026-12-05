// The v2.4 step panel only decides where and how each existing line is shown; it never changes text.
import { describe, expect, it } from 'vitest';
import { calloutsFor, splitNotes, whyFromAnswer, whyPoint } from './stepText';

describe('step panel text', () => {
  it('splits app comments out of the notes and marks code lines', () => {
    const { paper, comments } = splitNotes(['# Nested loops: Homework', '(The i-table and "# Outer loop / # Inner loop / # Total" are left blank in the notes.)', 'for(int i=1; i<=N; i++){']);
    expect(paper).toEqual([
      { text: '# Nested loops: Homework', mono: false },
      { text: 'for(int i=1; i<=N; i++){', mono: true },
    ]);
    expect(comments).toEqual(['The i-table and "# Outer loop / # Inner loop / # Total" are left blank in the notes.']);
  });

  it('a short part before ":" is the bold lead; the words are kept', () => {
    expect(whyPoint('Outer loop: i from N/2 to N → N − N/2 + 1 ≈ N/2 iterations.')).toEqual({ lead: 'Outer loop.', rest: 'i from N/2 to N → N − N/2 + 1 ≈ N/2 iterations.' });
    expect(whyPoint('This is the "N/2 LogN" tricky question listed in the course plan for TC 3.').lead).toBe('');
  });

  it('the item with worked numbers (N = …) goes in the Check box', () => {
    const r = whyFromAnswer(['Outer loop: N/2.', 'Total ≈ N/2 + (N/2)·log₂N. N = 16 → 9 outer, 36 inner.']);
    expect(r.check).toBe('Total ≈ N/2 + (N/2)·log₂N. N = 16 → 9 outer, 36 inner.');
    expect(r.points).toHaveLength(1);
  });

  it('extra items become callouts; an explicit kind wins', () => {
    expect(calloutsFor('ANALOGY', ['A shelf with rows.', 'Careful: int overflows.', { text: 'cin is faster with sync off.', kind: 'cpp' }, 'Plain extra.']).map((c) => c.kind)).toEqual(['picture', 'watch', 'cpp', 'extra']);
  });
});
