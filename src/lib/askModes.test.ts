// PAGES_V2_5.md section 5: Hint only never gives a code block longer than 2 lines; Quiz me replies
// are read into option cards; the request carries the mode.
import { describe, expect, it } from 'vitest';
import { enforceHint, HINT_REFUSAL, systemPrompt, validateAskInput } from './assistantContext';
import { parseQuiz } from './askModes';

describe('the AI helper modes', () => {
  it('Hint only: a code block of more than 2 lines is replaced', () => {
    const long = 'Try this:\n```cpp\nint c = 0;\nwhile(i > 1){\n  i = i/2; c++;\n}\n```';
    expect(enforceHint(long)).toBe(HINT_REFUSAL);
    const short = 'Look at this line:\n```cpp\nwhile(i > 1)\n```\nShould it run when i is 1?';
    expect(enforceHint(short)).toBe(short);
    expect(enforceHint('Write i for N = 16: 16, 8, 4, 2, 1.')).toBe('Write i for N = 16: 16, 8, 4, 2, 1.');
  });

  it('the system prompt has the mode rules', () => {
    expect(systemPrompt('Notebook AI', undefined, 'hint')).toContain('HINT ONLY MODE');
    expect(systemPrompt('Notebook AI', undefined, 'quiz')).toContain('QUIZ ME MODE');
    expect(systemPrompt('Notebook AI')).not.toContain('HINT ONLY MODE');
  });

  it('the request carries the style; an unknown style is refused', () => {
    const ok = validateAskInput({ question: 'Why?', lessonId: 'app', stepNumber: 0, style: 'hint' }, []);
    expect(ok.ok && ok.value.style).toBe('hint');
    expect(validateAskInput({ question: 'Why?', lessonId: 'app', stepNumber: 0, style: 'solve' }, []).ok).toBe(false);
  });

  it('Quiz me: the fixed format becomes a question with options', () => {
    const q = parseQuiz('Q: How many rounds for N = 16?\nA) 16\nB) 4\nC) 8\nANSWER: B\nWHY: 16 → 8 → 4 → 2 → 1.');
    expect(q).toEqual({ q: 'How many rounds for N = 16?', options: ['16', '4', '8'], answer: 1, why: '16 → 8 → 4 → 2 → 1.' });
    expect(parseQuiz('Just some text')).toBeNull();
  });

  it('reads Answer: / Why: in any case', () => {
    const q = parseQuiz('Q: How many halvings for 16?\nA) 2\nB) 4\nC) 8\nAnswer: b\nWhy: 16 → 8 → 4 → 2 → 1.');
    expect(q).toMatchObject({ answer: 1, why: '16 → 8 → 4 → 2 → 1.' });
  });
});
