// Checking numeric and output answers (docs/PRACTICE.md "Question kinds").

/** "1,275", " 1275 ", "50 %", "92B" → the number (null when it isn't one). */
export function readNumber(input: string, unit?: string): number | null {
  let s = input.trim().replace(/[\s,_]/g, '').replace(/[−–]/g, '-');
  if (unit && s.toLowerCase().endsWith(unit.toLowerCase())) s = s.slice(0, -unit.length);
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(s)) return null;
  return Number(s);
}

export type NumericCheck = 'correct' | 'wrong' | 'unreadable';

export function checkNumeric(input: string, answer: number, unit?: string): NumericCheck {
  const x = readNumber(input, unit);
  if (x === null) return 'unreadable';
  return Math.abs(x - answer) <= 1e-9 * Math.max(1, Math.abs(answer)) ? 'correct' : 'wrong';
}

const lines = (text: string) => text.replace(/\r\n/g, '\n').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').replace(/\n+$/, '').split('\n');

export type OutputCheck = { kind: 'correct' } | { kind: 'wrong'; line: number; yours: string | null; expected: string | null };

/** Line by line, ignoring spaces at line ends (and blank lines at the very end), never missing lines. */
export function checkOutput(input: string, answer: string): OutputCheck {
  const a = lines(input);
  const b = lines(answer);
  const n = Math.max(a.length, b.length);
  for (let k = 0; k < n; k++) {
    if (a[k] !== b[k]) return { kind: 'wrong', line: k + 1, yours: a[k] ?? null, expected: b[k] ?? null };
  }
  return { kind: 'correct' };
}
