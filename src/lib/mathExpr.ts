// A tiny formula language for growth-chart, order-ladder and term-share (docs/LESSON_FORMAT.md,
// "Math expressions"). Parsed by our own parser, NEVER eval:
//   N, numbers (1000, 1e5, 0.5), + - * /, ^ (power, right to left), ( ), log2() log10() sqrt() fact()
//   evaluate(expr, N)       a number (double)
//   evaluateExact(expr, N)  a BigInt when the result is a whole number built only from whole
//                           numbers, *, +, ^ and fact (2^64, 64!, 64^64 exactly); else null
//   pretty(expr)            display text: "100*log2(N)" → "100 log₂N", "N^2/10" → "N²/10"
//   formatNumber(x)         the shared number display (thousands separators, ≈ a × 10ᵏ for big)

export type MathNode =
  | { kind: 'num'; value: number; raw: string }
  | { kind: 'N' }
  | { kind: 'neg'; arg: MathNode }
  | { kind: 'bin'; op: '+' | '-' | '*' | '/' | '^'; left: MathNode; right: MathNode }
  | { kind: 'call'; fn: 'log2' | 'log10' | 'sqrt' | 'fact'; arg: MathNode };

export class MathError extends Error {}

const FUNCTIONS = ['log2', 'log10', 'sqrt', 'fact'] as const;

/** Parses a formula; throws MathError with a clear message. */
export function parseMath(text: string): MathNode {
  const src = text.trim();
  let p = 0;
  const peek = () => {
    while (src[p] === ' ') p++;
    return src[p] ?? '';
  };
  const fail = (what: string): never => {
    throw new MathError(`"${text}": ${what} at position ${p + 1}`);
  };

  const primary = (): MathNode => {
    const c = peek();
    if (c === '(') {
      p++;
      const e = expr();
      if (peek() !== ')') fail("expected ')'");
      p++;
      return e;
    }
    const num = /^(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(p));
    if (num) {
      p += num[0].length;
      return { kind: 'num', value: Number(num[0]), raw: num[0] };
    }
    const word = /^[A-Za-z_]\w*/.exec(src.slice(p));
    if (word) {
      p += word[0].length;
      if (word[0] === 'N') return { kind: 'N' };
      if ((FUNCTIONS as readonly string[]).includes(word[0])) {
        if (peek() !== '(') fail(`expected '(' after ${word[0]}`);
        p++;
        const arg = expr();
        if (peek() !== ')') fail("expected ')'");
        p++;
        return { kind: 'call', fn: word[0] as MathNode & { kind: 'call' } extends { fn: infer F } ? F : never, arg };
      }
      return fail(`unknown name "${word[0]}" (use N, log2, log10, sqrt, fact)`);
    }
    return fail(c === '' ? 'the formula ends too early' : `unexpected "${c}"`);
  };
  const unary = (): MathNode => {
    if (peek() === '-') {
      p++;
      return { kind: 'neg', arg: unary() };
    }
    return power();
  };
  const power = (): MathNode => {
    const base = primary();
    if (peek() === '^') {
      p++;
      return { kind: 'bin', op: '^', left: base, right: unary() };
    }
    return base;
  };
  const term = (): MathNode => {
    let left = unary();
    for (;;) {
      const c = peek();
      if (c !== '*' && c !== '/') return left;
      p++;
      if (src[p] === '*') fail('"**" is not a power here: use ^');
      left = { kind: 'bin', op: c, left, right: unary() };
    }
  };
  const expr = (): MathNode => {
    let left = term();
    for (;;) {
      const c = peek();
      if (c !== '+' && c !== '-') return left;
      p++;
      left = { kind: 'bin', op: c, left, right: term() };
    }
  };
  if (src === '') fail('the formula is empty');
  const tree = expr();
  if (peek() !== '') fail(`unexpected "${peek()}"`);
  return tree;
}

// ---------- evaluating ----------

/** Γ(x) by the Lanczos approximation (for fact of non-whole N on a smooth chart). */
function gamma(x: number): number {
  if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gamma(1 - x));
  const g = 7;
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  x -= 1;
  let a = c[0] as number;
  const t = x + g + 0.5;
  for (let i = 1; i < g + 2; i++) a += (c[i] as number) / (x + i);
  return Math.sqrt(2 * Math.PI) * t ** (x + 0.5) * Math.exp(-t) * a;
}

function factorial(n: number): number {
  if (Number.isInteger(n) && n >= 0) {
    if (n > 170) return Infinity;
    let f = 1;
    for (let k = 2; k <= n; k++) f *= k;
    return f;
  }
  return gamma(n + 1);
}

function evalNode(e: MathNode, N: number): number {
  switch (e.kind) {
    case 'num':
      return e.value;
    case 'N':
      return N;
    case 'neg':
      return -evalNode(e.arg, N);
    case 'call': {
      const x = evalNode(e.arg, N);
      return e.fn === 'log2' ? Math.log2(x) : e.fn === 'log10' ? Math.log10(x) : e.fn === 'sqrt' ? Math.sqrt(x) : factorial(x);
    }
    case 'bin': {
      const a = evalNode(e.left, N);
      const b = evalNode(e.right, N);
      return e.op === '+' ? a + b : e.op === '-' ? a - b : e.op === '*' ? a * b : e.op === '/' ? a / b : a ** b;
    }
  }
}

const cache = new Map<string, MathNode>();
function tree(expr: string): MathNode {
  let t = cache.get(expr);
  if (!t) {
    t = parseMath(expr);
    cache.set(expr, t);
  }
  return t;
}

export function evaluate(expr: string, N: number): number {
  return evalNode(tree(expr), N);
}

function exactNode(e: MathNode, N: bigint): bigint | null {
  switch (e.kind) {
    case 'num':
      return Number.isInteger(e.value) && /^\d+$/.test(e.raw) ? BigInt(e.raw) : null;
    case 'N':
      return N;
    case 'neg':
      return null;
    case 'call': {
      if (e.fn !== 'fact') return null;
      const n = exactNode(e.arg, N);
      if (n === null || n < 0n || n > 5000n) return null;
      let f = 1n;
      for (let k = 2n; k <= n; k++) f *= k;
      return f;
    }
    case 'bin': {
      if (e.op !== '+' && e.op !== '*' && e.op !== '^') return null;
      const a = exactNode(e.left, N);
      const b = exactNode(e.right, N);
      if (a === null || b === null) return null;
      if (e.op === '+') return a + b;
      if (e.op === '*') return a * b;
      if (b < 0n || b > 100000n) return null;
      return a ** b;
    }
  }
}

/** An exact whole-number value (BigInt), or null when the formula is not purely whole-number maths. */
export function evaluateExact(expr: string, N: number): bigint | null {
  if (!Number.isInteger(N) || N < 0) return null;
  return exactNode(tree(expr), BigInt(N));
}

// ---------- display ----------

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
export const superscript = (s: string) => s.split('').map((c) => SUP[c] ?? c).join('');

const isSimple = (e: MathNode) => e.kind === 'N' || e.kind === 'num';

function prettyNode(e: MathNode, parent: number): string {
  // precedence: + - 1, * / 2, unary 3, ^ 4, atoms 5
  const wrap = (s: string, mine: number) => (mine < parent ? `(${s})` : s);
  switch (e.kind) {
    case 'num':
      return e.raw.replace(/^(\d+)e(\d+)$/i, (_, a, b) => `${a} × 10${superscript(b)}`);
    case 'N':
      return 'N';
    case 'neg':
      return wrap(`−${prettyNode(e.arg, 3)}`, 3);
    case 'call': {
      const inner = prettyNode(e.arg, isSimple(e.arg) ? 5 : 6);
      if (e.fn === 'log2') return `log₂${inner}`;
      if (e.fn === 'log10') return `log₁₀${inner}`;
      if (e.fn === 'sqrt') return `√${inner}`;
      return `${inner}!`;
    }
    case 'bin': {
      if (e.op === '^') {
        const base = prettyNode(e.left, 5);
        if (e.right.kind === 'num' && /^\d+$/.test(e.right.raw)) return wrap(`${base}${superscript(e.right.raw)}`, 4);
        return wrap(`${base}^${prettyNode(e.right, 5)}`, 4);
      }
      if (e.op === '*') {
        const l = prettyNode(e.left, 2);
        const r = prettyNode(e.right, 2);
        // 100N, 10N², 100 log₂N, N log₂N, N√N
        if (e.left.kind === 'num' && /^[N√]/.test(r)) return wrap(`${l}${r}`, 2);
        if (/^log/.test(r)) return wrap(`${l} ${r}`, 2);
        if (e.left.kind === 'N' && /^√/.test(r)) return wrap(`${l}${r}`, 2);
        return wrap(`${l} × ${r}`, 2);
      }
      if (e.op === '/') return wrap(`${prettyNode(e.left, 2)}/${prettyNode(e.right, 3)}`, 2);
      return wrap(`${prettyNode(e.left, 1)} ${e.op === '+' ? '+' : '−'} ${prettyNode(e.right, 2)}`, 1);
    }
  }
}

export function pretty(expr: string): string {
  return prettyNode(tree(expr), 0);
}

const groups = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

function scientific(mantissaDigits: string, exponent: number, negative = false): string {
  const m = `${mantissaDigits[0]}.${(mantissaDigits.slice(1, 3) || '00').padEnd(2, '0')}`;
  return `≈ ${negative ? '−' : ''}${m} × 10${superscript(String(exponent))}`;
}

/**
 * Numbers as the diagrams show them: whole numbers with thousands separators up to 15 digits,
 * bigger ones as "≈ 1.84 × 10¹⁹"; decimals with 1 place ("664.4"), or none when within 0.001 of a
 * whole number.
 */
export function formatNumber(x: number | bigint): string {
  if (typeof x === 'bigint') {
    const neg = x < 0n;
    const digits = (neg ? -x : x).toString();
    if (digits.length <= 15) return `${neg ? '−' : ''}${groups(digits)}`;
    // round the mantissa to 3 significant digits
    const lead = Math.round(Number(digits.slice(0, 4)) / 10);
    const carry = lead >= 1000;
    return scientific(String(carry ? 100 : lead), digits.length - 1 + (carry ? 1 : 0), neg);
  }
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const whole = Math.abs(x - Math.round(x)) < 0.001;
  if (Math.abs(x) >= 1e15) {
    const exp = Math.floor(Math.log10(Math.abs(x)));
    const mant = Math.abs(x) / 10 ** exp;
    return scientific(mant.toFixed(2).replace('.', ''), exp, x < 0);
  }
  if (whole) return `${x < 0 ? '−' : ''}${groups(String(Math.abs(Math.round(x))))}`;
  return `${x < 0 ? '−' : ''}${groups(String(Math.trunc(Math.abs(x))))}.${Math.round((Math.abs(x) % 1) * 10) % 10}`;
}

/** How many digits a whole number has. */
export const digitCount = (x: bigint) => (x < 0n ? -x : x).toString().length;
