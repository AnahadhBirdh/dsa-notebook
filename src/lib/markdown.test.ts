import { describe, expect, it } from 'vitest';
import { latexToText, parseInline, parseMarkdown } from './markdown';

describe('parseInline', () => {
  it('bold, italic, code', () => {
    expect(parseInline('a **b** *c* `d`')).toEqual([
      { kind: 'text', text: 'a ' },
      { kind: 'bold', children: [{ kind: 'text', text: 'b' }] },
      { kind: 'text', text: ' ' },
      { kind: 'italic', children: [{ kind: 'text', text: 'c' }] },
      { kind: 'text', text: ' ' },
      { kind: 'code', text: 'd' },
    ]);
  });

  it('i*i <= N and c*2 are not italic', () => {
    expect(parseInline('loop while i*i <= N, then c*2')).toEqual([{ kind: 'text', text: 'loop while i*i <= N, then c*2' }]);
  });

  it('step references', () => {
    expect(parseInline('See (Class 1 · step 17).')).toEqual([
      { kind: 'text', text: 'See ' },
      { kind: 'ref', classNumber: 1, stepNumber: 17, text: '(Class 1 · step 17)' },
      { kind: 'text', text: '.' },
    ]);
  });

  it('raw HTML stays text', () => {
    expect(parseInline('<img src=x onerror=alert(1)>')).toEqual([{ kind: 'text', text: '<img src=x onerror=alert(1)>' }]);
  });
});

describe('parseMarkdown', () => {
  it('paragraphs, lists, headings and code blocks', () => {
    const blocks = parseMarkdown('# Idea\nFirst line\nsecond line\n\n- one\n- two\n  more\n1. a\n2. b\n\n```cpp\nint c=0;\n```\nEnd');
    expect(blocks.map((b) => b.kind)).toEqual(['heading', 'paragraph', 'list', 'list', 'code', 'paragraph']);
    expect(blocks[2]).toEqual({
      kind: 'list',
      ordered: false,
      items: [[{ kind: 'text', text: 'one' }], [{ kind: 'text', text: 'two\nmore' }]],
    });
    expect(blocks[3]).toMatchObject({ kind: 'list', ordered: true });
    expect(blocks[4]).toEqual({ kind: 'code', language: 'cpp', content: 'int c=0;' });
  });

  it('an unclosed code block runs to the end', () => {
    expect(parseMarkdown('```\nint x;\nx++;')).toEqual([{ kind: 'code', language: '', content: 'int x;\nx++;' }]);
  });
});

describe('LaTeX maths in answers', () => {
  it('becomes plain text', () => {
    expect(parseInline('loop up to $\\sqrt{N}$ with $N = 36$ and $i \\times i \\le N$')).toEqual([
      { kind: 'text', text: 'loop up to √N with N = 36 and i × i ≤ N' },
    ]);
    expect(latexToText('\\frac{N}{2}')).toBe('N/2');
    expect(latexToText('\\sqrt{N+1}')).toBe('√(N+1)');
    expect(latexToText('\\log_2 N')).toBe('log_2 N');
  });
  it('a lone $ is left alone', () => {
    expect(parseInline('costs $5 today')).toEqual([{ kind: 'text', text: 'costs $5 today' }]);
  });
});
