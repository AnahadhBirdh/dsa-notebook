// Formula answers (docs/PRACTICE.md): the student types a formula in N ("N(N+1)/2", "2N", "N²").
// Two formulas are the same when they give the same value at N = 1 … 30 (and for the other
// variables, a few values each), so "(N^2+N)/2" and "0.5*N*N+0.5*N" match "N(N+1)/2" but
// "N^2/2" doesn't. Implicit multiplication is allowed. A formula we can't read is a friendly
// message, never a wrong answer. Evaluated by our own parser (src/lib/mathExpr.ts), never eval.

import { evaluate, MathError, parseMath } from '../mathExpr';

const FUNCTIONS = ['log2', 'log10', 'sqrt', 'fact'];

type Token = { t: 'num' | 'var' | 'fn' | 'op' | 'open' | 'close'; s: string };

/** Turns what people type into the formula language: "2N(N+1)" → "2*N*(N+1)". */
export function normalizeFormula(input: string, variables: string[]): { ok: true; expr: string } | { ok: false; error: string } {
  const src = input
    .trim()
    .replace(/[×·]/g, '*')
    .replace(/[−–]/g, '-')
    .replace(/÷/g, '/')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/\*\*/g, '^')
    .replace(/√\s*\(/g, 'sqrt(')
    .replace(/√\s*([A-Za-z0-9]+)/g, 'sqrt($1)')
    .replace(/\blog\s*\(/g, 'log2(')
    .replace(/\blog₂\s*\(/g, 'log2(');
  if (src === '') return { ok: false, error: 'the answer is empty' };
  const tokens: Token[] = [];
  for (let p = 0; p < src.length; ) {
    const c = src[p] as string;
    if (c === ' ') {
      p++;
      continue;
    }
    const num = /^(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(p));
    if (num) {
      tokens.push({ t: 'num', s: num[0] });
      p += num[0].length;
      continue;
    }
    const word = /^[A-Za-z_]\w*/.exec(src.slice(p));
    if (word) {
      const w = word[0];
      p += w.length;
      if (FUNCTIONS.includes(w)) {
        tokens.push({ t: 'fn', s: w });
        continue;
      }
      // "NN" = N × N; every letter must be a variable
      for (const ch of w) {
        if (!variables.includes(ch)) return { ok: false, error: `"${w}" is not something I know (use ${variables.join(', ')}, numbers, + − × / ^ and brackets)` };
        tokens.push({ t: 'var', s: ch });
      }
      continue;
    }
    if (c === '(' || c === '[') tokens.push({ t: 'open', s: '(' });
    else if (c === ')' || c === ']') tokens.push({ t: 'close', s: ')' });
    else if ('+-*/^'.includes(c)) tokens.push({ t: 'op', s: c });
    else return { ok: false, error: `"${c}" can't be used in a formula` };
    p++;
  }
  // implicit multiplication: 2N, N(…), (…)(…), (…)N, N N
  const out: string[] = [];
  tokens.forEach((tk, k) => {
    const prev = tokens[k - 1];
    if (prev && (prev.t === 'num' || prev.t === 'var' || prev.t === 'close') && (tk.t === 'num' || tk.t === 'var' || tk.t === 'open' || tk.t === 'fn')) out.push('*');
    out.push(tk.s);
  });
  return { ok: true, expr: out.join('') };
}

/** Reads a formula (also checks that it parses). */
export function parseFormula(input: string, variables: string[] = ['N']): { ok: true; expr: string } | { ok: false; error: string } {
  const n = normalizeFormula(input, variables);
  if (!n.ok) return n;
  try {
    parseMath(substitute(n.expr, variables, Object.fromEntries(variables.map((v) => [v, 1]))));
    return n;
  } catch (e) {
    return { ok: false, error: e instanceof MathError ? e.message.replace(/^"[^"]*": /, '') : String(e) };
  }
}

/** Puts numbers in for the variables other than N (the formula language knows only N). */
function substitute(expr: string, variables: string[], values: Record<string, number>): string {
  return expr.replace(/[A-Za-z_]\w*/g, (w) => (w !== 'N' && variables.includes(w) ? `(${values[w]})` : w));
}

function valueAt(expr: string, variables: string[], values: Record<string, number>): number {
  return evaluate(substitute(expr, variables, values), values.N ?? 1);
}

export type FormulaCheck = { kind: 'correct' } | { kind: 'wrong'; at: Record<string, number>; yours: number; expected: number } | { kind: 'unreadable'; error: string };

/** Is the student's formula the same as the answer, at N = 1 … 30 (other variables: 1 … 6)? */
export function checkFormula(input: string, answer: string, variables: string[] = ['N']): FormulaCheck {
  const mine = parseFormula(input, variables);
  if (!mine.ok) return { kind: 'unreadable', error: mine.error };
  const theirs = parseFormula(answer, variables);
  if (!theirs.ok) return { kind: 'unreadable', error: `the stored answer can't be read: ${theirs.error}` };
  const others = variables.filter((v) => v !== 'N');
  const grids: Record<string, number>[] = [];
  for (let n = 1; n <= 30; n++) {
    if (others.length === 0) grids.push({ N: n });
    else for (let k = 1; k <= 6; k++) grids.push({ N: n, ...Object.fromEntries(others.map((v, j) => [v, ((k + j) % 6) + 1])) });
  }
  for (const at of grids) {
    const a = valueAt(mine.expr, variables, at);
    const b = valueAt(theirs.expr, variables, at);
    if (!(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)))) return { kind: 'wrong', at, yours: a, expected: b };
  }
  return { kind: 'correct' };
}
