import { describe, expect, it } from 'vitest';
import { addQuote, createNote, updateNote } from './actions';
import { notesToMarkdown } from './exportNotes';
import { EMPTY } from './model';

describe('saving quotes and notes', () => {
  it('a quote goes into the step\'s newest note, or a new one', () => {
    const first = addQuote(EMPTY, { text: 'i * i <= N', from: 'notes', stepKey: 'class-01/opt-3' });
    expect(first.data.notes).toHaveLength(1);
    const second = addQuote(first.data, { text: 'if(i==N/i){ c=c+1; }', from: 'code', stepKey: 'class-01/opt-3' });
    expect(second.data.notes).toHaveLength(1);
    expect(second.data.notes[0]?.quotes.map((q) => q.from)).toEqual(['notes', 'code']);
  });
  it('an AI answer without a step goes to a free page', () => {
    const r = addQuote(EMPTY, { text: 'answer', from: 'ai', stepKey: '' }, 'Saved from Notebook AI');
    expect(r.data.notes[0]).toMatchObject({ title: 'Saved from Notebook AI' });
    expect(r.data.notes[0]?.stepKey).toBeUndefined();
  });
  it('updatedAt only moves when something changed', () => {
    const { data, note } = createNote(EMPTY, { body: 'x' });
    expect(updateNote(data, note.id, { body: 'x' }).notes[0]).toBe(data.notes[0]);
  });
});

describe('Markdown export', () => {
  it('groups by class, with quotes and links back', () => {
    const { data } = addQuote(EMPTY, { text: 'i * i <= N', from: 'notes', stepKey: 'class-01/opt-3' });
    const withBody = updateNote(data, data.notes[0]!.id, { body: 'my words', tags: ['sqrt'] });
    const md = notesToMarkdown(withBody, 'https://example.org/');
    expect(md).toContain('## Class 1 ·');
    expect(md).toContain('### Step 17 · Observation in the green block');
    expect(md).toContain('> i * i <= N');
    expect(md).toContain('_From the notes · [Class 1 · step 17](https://example.org/#/lesson/class-01/17)_');
    expect(md).toContain('my words');
    expect(md).toContain('#sqrt');
  });
});
