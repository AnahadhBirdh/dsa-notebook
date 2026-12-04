// Exact little polynomials for loop bounds (static analysis): N/2, N - 1, i*i, N/i …
// A loop from N/2 to N runs N - N/2 = N/2 rounds (linear), but from N - 1 to N only 1: so the
// analyzer keeps the coefficients until it asks for the magnitude.

import type { Expr } from '../playground/ast';
import { mono, simplify, type Cx } from './cx';

export interface Term {
  c: number;
  pow: Record<string, number>;
}

export type Poly = Term[];

const EPS = 1e-9;
const key = (pow: Record<string, number>) =>
  Object.entries(pow)
    .filter(([, p]) => Math.abs(p) > EPS)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([v, p]) => `${v}^${p}`)
    .join('*');

export function normalize(p: Poly): Poly {
  const map = new Map<string, Term>();
  for (const t of p) {
    const pow = Object.fromEntries(Object.entries(t.pow).filter(([, x]) => Math.abs(x) > EPS));
    const k = key(pow);
    const prev = map.get(k);
    map.set(k, { c: (prev?.c ?? 0) + t.c, pow });
  }
  return [...map.values()].filter((t) => Math.abs(t.c) > EPS);
}

export const constant = (c: number): Poly => (Math.abs(c) > EPS ? [{ c, pow: {} }] : []);
export const variable = (v: string): Poly => [{ c: 1, pow: { [v]: 1 } }];
export const plus = (a: Poly, b: Poly) => normalize([...a, ...b]);
export const scale = (a: Poly, k: number) => normalize(a.map((t) => ({ ...t, c: t.c * k })));
export const minus = (a: Poly, b: Poly) => plus(a, scale(b, -1));

export function times(a: Poly, b: Poly): Poly {
  const out: Term[] = [];
  for (const x of a)
    for (const y of b) {
      const pow = { ...x.pow };
      for (const [v, p] of Object.entries(y.pow)) pow[v] = (pow[v] ?? 0) + p;
      out.push({ c: x.c * y.c, pow });
    }
  return normalize(out);
}

/** a / b, when b is a single term (a constant or a power of variables). */
export function divide(a: Poly, b: Poly): Poly | null {
  const nb = normalize(b);
  if (nb.length !== 1) return null;
  const t = nb[0] as Term;
  const inv: Term = { c: 1 / t.c, pow: Object.fromEntries(Object.entries(t.pow).map(([v, p]) => [v, -p])) };
  return times(a, [inv]);
}

export const isConstant = (p: Poly) => normalize(p).every((t) => Object.keys(t.pow).length === 0);
export const constValue = (p: Poly) => normalize(p).reduce((s, t) => s + (Object.keys(t.pow).length === 0 ? t.c : 0), 0);
export const usesVar = (p: Poly, v: string) => normalize(p).some((t) => (t.pow[v] ?? 0) !== 0);

/** The biggest terms only (a Big-O). Null when the value is 0 or negative for large sizes. */
export function magnitude(p: Poly): Cx | null {
  const terms = normalize(p);
  if (terms.length === 0) return null;
  const leq = (a: Term, b: Term) => {
    const vs = new Set([...Object.keys(a.pow), ...Object.keys(b.pow)]);
    for (const v of vs) if ((a.pow[v] ?? 0) > (b.pow[v] ?? 0) + EPS) return false;
    return true;
  };
  const top = terms.filter((t) => !terms.some((u) => u !== t && leq(t, u) && !leq(u, t)));
  // the biggest terms decide the sign
  const groups = new Map<string, number>();
  for (const t of top) groups.set(key(t.pow), (groups.get(key(t.pow)) ?? 0) + t.c);
  const positive = [...groups.entries()].filter(([, c]) => c > EPS);
  if (positive.length === 0) {
    // the top terms cancel or are negative: try what is left
    const rest = terms.filter((t) => !top.includes(t));
    if (rest.length === 0 || [...groups.values()].some((c) => c < -EPS)) return null;
    return magnitude(rest);
  }
  const kept = top.filter((t) => (groups.get(key(t.pow)) ?? 0) > EPS);
  return simplify(kept.map((t) => mono({ pow: t.pow })));
}

/** pow(x, k) is the maths function (not one the student wrote with that name). */
let mathPow = true;
export function setMathPow(on: boolean): void {
  mathPow = on;
}

/**
 * A piece of code as a polynomial, if it is one (numbers, known variables, + - *, / by a term,
 * pow(x, k) with a constant whole number k).
 */
export function polyOf(e: Expr, lookup: (name: string) => Poly | null): Poly | null {
  switch (e.kind) {
    case 'call': {
      if (!mathPow || e.name !== 'pow' || e.args.length !== 2) return null;
      const base = polyOf(e.args[0] as Expr, lookup);
      const k = polyOf(e.args[1] as Expr, lookup);
      if (!base || !k || !isConstant(k)) return null;
      const n = constValue(k);
      if (!Number.isInteger(n) || n < 0 || n > 6) return null;
      let out: Poly = constant(1);
      for (let t = 0; t < n; t++) out = times(out, base);
      return out;
    }
    case 'num':
      return constant(e.value);
    case 'var':
      return lookup(e.name);
    case 'method':
      // v4: v.size() is the container's size; a row's g[i].size() its row length
      if (e.name !== 'size' || e.args.length !== 0) return null;
      if (e.obj.kind === 'var') return lookup(`#size:${e.obj.name}`);
      if (e.obj.kind === 'index' && e.obj.array.kind === 'var') return lookup(`#cols:${e.obj.array.name}`);
      return null;
    case 'cast':
      return polyOf(e.arg, lookup);
    case 'unary': {
      const a = polyOf(e.arg, lookup);
      return a && e.op === '-' ? scale(a, -1) : e.op === '+' ? a : null;
    }
    case 'binary': {
      const a = polyOf(e.left, lookup);
      const b = polyOf(e.right, lookup);
      if (!a || !b) return null;
      switch (e.op) {
        case '+':
          return plus(a, b);
        case '-':
          return minus(a, b);
        case '*':
          return times(a, b);
        case '/':
          return divide(a, b);
        default:
          return null;
      }
    }
    default:
      return null;
  }
}

export function formatPoly(p: Poly): string {
  const terms = normalize(p);
  if (terms.length === 0) return '0';
  return terms
    .map((t) => {
      const vars = Object.entries(t.pow)
        .map(([v, x]) => (x === 1 ? v : x === -1 ? `/${v}` : x === 2 ? `${v}²` : x === 3 ? `${v}³` : `${v}^${x}`))
        .join('');
      const abs = Math.abs(t.c);
      const inv = 1 / abs;
      // N/2 rather than 0.5N
      if (vars && abs < 1 && Math.abs(inv - Math.round(inv)) < 1e-9) return `${t.c < 0 ? '-' : '+'}${vars}/${Math.round(inv)}`;
      const c = abs === 1 && vars ? '' : Number(abs.toFixed(3)).toString();
      return `${t.c < 0 ? '-' : '+'}${c}${vars}`;
    })
    .join(' ')
    .replace(/^\+/, '')
    .replace(/ \+/g, ' + ')
    .replace(/ -/g, ' − ');
}
