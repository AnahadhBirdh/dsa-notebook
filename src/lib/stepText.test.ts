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

  it('a short part ending in ":" or "→" is the bold lead (Part 28 item 2); the words are kept', () => {
    expect(whyPoint('Outer loop: i from N/2 to N → N − N/2 + 1 ≈ N/2 iterations.')).toEqual({ lead: 'Outer loop:', rest: 'i from N/2 to N → N − N/2 + 1 ≈ N/2 iterations.' });
    expect(whyPoint('This is the "N/2 LogN" tricky question listed in the course plan for TC 3.').lead).toBe('');
    // no ":" / "→" lead: no bold at all (the first sentence is not made a lead)
    expect(whyPoint('The loop runs twice. Then it stops.')).toEqual({ lead: '', rest: 'The loop runs twice. Then it stops.' });
  });

  it('worked numbers (N = 16 →, or "Check …") go in the Check box; the course plan is a note, last', () => {
    const r = whyFromAnswer(['Outer loop: N/2.', 'Total ≈ N/2 + (N/2)·log₂N. N = 16 → 9 outer, 36 inner.', 'Course plan: this is the tricky question listed for TC 3.', 'Check: N = 4 gives 8.']);
    expect(r.check).toBe('Total ≈ N/2 + (N/2)·log₂N. N = 16 → 9 outer, 36 inner. Check: N = 4 gives 8.');
    expect(r.points.map((p) => p.lead)).toEqual(['Outer loop:']);
    expect(r.note).toBe('Course plan: this is the tricky question listed for TC 3.');
  });

  it('Class 4 hw1: two points, the Check box and the course-plan note', () => {
    const r = whyFromAnswer([
      'Outer loop: i from N/2 to N → N − N/2 + 1 ≈ N/2 iterations.',
      'Inner loop: j starts at N every time and halves until it reaches 1 → log₂N iterations (like the Class 3 halving loop).',
      'Total ≈ N/2 + (N/2)·log₂N → O(N log N). N = 16 → 9 outer, 9 × 4 = 36 inner.',
      'Course plan: this is the "N/2 LogN" tricky question listed for TC 3.',
    ]);
    expect(r.points).toHaveLength(2);
    expect(r.check).toMatch(/^Total/);
    expect(r.note).toMatch(/^Course plan/);
  });

  it('extra items become callouts; an explicit kind wins', () => {
    expect(calloutsFor('ANALOGY', ['A shelf with rows.', 'Careful: int overflows.', { text: 'cin is faster with sync off.', kind: 'cpp' }, 'Plain extra.']).map((c) => c.kind)).toEqual(['picture', 'watch', 'cpp', 'extra']);
  });
});
