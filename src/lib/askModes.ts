// The AI helper's Quiz me replies (docs/PAGES_V2_5.md section 5): the model answers in a fixed
// format (assistantContext QUIZ_RULES); this reads it into a question with option cards. A reply
// that does not follow the format is shown as plain text instead.

export interface QuizQuestion {
  q: string;
  options: string[];
  /** index of the right option */
  answer: number;
  why: string;
}

export function parseQuiz(text: string): QuizQuestion | null {
  const q = /^\s*Q:\s*(.+)$/im.exec(text)?.[1]?.trim();
  const options = [...text.matchAll(/^\s*([A-D])\)\s*(.+)$/gm)].map((m) => (m[2] ?? '').trim());
  const ans = /^\s*ANSWER:\s*([A-D])\b/im.exec(text)?.[1]?.toUpperCase();
  const why = /^\s*WHY:\s*(.+)$/im.exec(text)?.[1]?.trim() ?? '';
  if (!q || options.length < 2 || !ans) return null;
  const answer = ans.charCodeAt(0) - 65;
  if (answer < 0 || answer >= options.length) return null;
  return { q, options, answer, why };
}
