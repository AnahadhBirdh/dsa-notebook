// Big-O algebra for the complexity analyzer (docs/COMPLEXITY.md).
//
// A complexity is a SUM of monomials, with smaller terms dropped (worst case, constants gone):
//   monomial = Π over variables of  v^p · (log v)^q   ·  optional a^v (exponential)  ·  optional v!
// p may be a fraction: √N is N^(1/2), ∛N is N^(1/3). Different letters (N, M) never merge:
// N + M stays N + M, N·M is "N × M".
// Loop variables (i, j) can appear while analysing; they are summed away before the answer.
// min(a, b) (a loop bounded by two sizes, `i<=a && i<=b`) is a size of its own, named "min(a,b)":
// it is printed "min(a, b)", read back by parseCx, and evaluated as the smaller of a and b.

/** The size "min(a,b)" (letters sorted), and its parts. */
export const minOf = (...letters: string[]) => `min(${[...new Set(letters)].sort().join(',')})`;
export const minParts = (v: string): string[] | null => (/^min\((.+)\)$/.exec(v)?.[1]?.split(',') ?? null);

export interface Mono {
  /** variable → polynomial power (1 = N, 2 = N², 0.5 = √N; negative inside sums, e.g. N/i). */
  pow: Record<string, number>;
  /** variable → power of its logarithm. */
  log: Record<string, number>;
  /** variable → base of an exponential factor (2^N, 4^N). */
  exp: Record<string, number>;
  /** variables with a factorial factor (N!). */
  fact: string[];
}

export type Cx = Mono[];

const EPS = 1e-9;
const same = (a: number, b: number) => Math.abs(a - b) < EPS;

export const mono = (m: Partial<Mono> = {}): Mono => ({ pow: { ...m.pow }, log: { ...m.log }, exp: { ...m.exp }, fact: [...(m.fact ?? [])] });

/** O(1) */
export const ONE: Cx = [mono()];

export const power = (v: string, p = 1): Cx => [mono({ pow: { [v]: p } })];
export const logOf = (v: string, q = 1): Cx => [mono({ log: { [v]: q } })];
export const expOf = (v: string, base: number): Cx => [mono({ exp: { [v]: base } })];

function cleanMono(m: Mono): Mono {
  const out = mono();
  for (const [v, p] of Object.entries(m.pow)) if (!same(p, 0)) out.pow[v] = p;
  for (const [v, q] of Object.entries(m.log)) if (!same(q, 0)) out.log[v] = q;
  for (const [v, b] of Object.entries(m.exp)) if (b > 1 + EPS) out.exp[v] = b;
  out.fact = [...new Set(m.fact)].sort();
  return out;
}

export function vars(m: Mono): string[] {
  return [...new Set([...Object.keys(m.pow), ...Object.keys(m.log), ...Object.keys(m.exp), ...m.fact])].sort();
}

/** How fast one variable's part grows: [factorial, exponential base, power, log power]. */
function growth(m: Mono, v: string): [number, number, number, number] {
  return [m.fact.includes(v) ? 1 : 0, m.exp[v] ?? 1, m.pow[v] ?? 0, m.log[v] ?? 0];
}

function cmpGrowth(a: [number, number, number, number], b: [number, number, number, number]): number {
  for (let k = 0; k < 4; k++) {
    const x = a[k] as number;
    const y = b[k] as number;
    if (!same(x, y)) return x < y ? -1 : 1;
  }
  return 0;
}

/** a grows no faster than b, in every variable. */
export function monoLeq(a: Mono, b: Mono): boolean {
  const all = new Set([...vars(a), ...vars(b)]);
  for (const v of all) if (cmpGrowth(growth(a, v), growth(b, v)) > 0) return false;
  return true;
}

export const monoEq = (a: Mono, b: Mono) => monoLeq(a, b) && monoLeq(b, a);

/** Removes terms that a bigger term already covers (O(N + N²) = O(N²)). */
export function simplify(cx: Cx): Cx {
  const clean = cx.map(cleanMono);
  const kept: Mono[] = [];
  for (const m of clean) {
    if (kept.some((k) => monoLeq(m, k))) continue;
    for (let i = kept.length - 1; i >= 0; i--) if (monoLeq(kept[i] as Mono, m)) kept.splice(i, 1);
    kept.push(m);
  }
  // A constant only survives alone.
  const nonConst = kept.filter((m) => vars(m).length > 0);
  return nonConst.length > 0 ? nonConst : kept.length > 0 ? [mono()] : [];
}

export function add(...parts: Cx[]): Cx {
  return simplify(parts.flat());
}

export function mulMono(a: Mono, b: Mono): Mono {
  const out = mono(a);
  for (const [v, p] of Object.entries(b.pow)) out.pow[v] = (out.pow[v] ?? 0) + p;
  for (const [v, q] of Object.entries(b.log)) out.log[v] = (out.log[v] ?? 0) + q;
  for (const [v, base] of Object.entries(b.exp)) out.exp[v] = (out.exp[v] ?? 1) * base;
  out.fact = [...out.fact, ...b.fact];
  return cleanMono(out);
}

export function mul(a: Cx, b: Cx): Cx {
  if (a.length === 0 || b.length === 0) return [];
  return simplify(a.flatMap((x) => b.map((y) => mulMono(x, y))));
}

/** Both describe the same growth. */
export function cxEqual(a: Cx, b: Cx): boolean {
  const x = simplify(a);
  const y = simplify(b);
  return x.length === y.length && x.every((m) => y.some((n) => monoEq(m, n)));
}

/** Every term of a is covered by b (a = O(b)). */
export function cxLeq(a: Cx, b: Cx): boolean {
  return simplify(a).every((m) => simplify(b).some((n) => monoLeq(m, n)));
}

export function mentions(cx: Cx, v: string): boolean {
  return cx.some((m) => vars(m).includes(v));
}

/** Replaces variable v by a complexity (e.g. a loop variable by its largest value). */
export function substitute(cx: Cx, v: string, by: Cx): Cx {
  return simplify(
    cx.flatMap((m) => {
      const p = m.pow[v] ?? 0;
      const q = m.log[v] ?? 0;
      if (same(p, 0) && same(q, 0) && m.exp[v] === undefined && !m.fact.includes(v)) return [m];
      if (m.exp[v] !== undefined || m.fact.includes(v)) return [];
      const rest = mono(m);
      delete rest.pow[v];
      delete rest.log[v];
      let out: Cx = [rest];
      if (!same(p, 0)) out = mul(out, raise(by, p));
      if (!same(q, 0)) out = mul(out, raiseLog(by, q));
      return out;
    }),
  );
}

/** cx^p for a single-term cx (for sums: the biggest term). */
export function raise(cx: Cx, p: number): Cx {
  return simplify(
    cx.map((m) => {
      const out = mono();
      for (const [v, x] of Object.entries(m.pow)) out.pow[v] = x * p;
      for (const [v, q] of Object.entries(m.log)) out.log[v] = q * p;
      for (const [v, b] of Object.entries(m.exp)) out.exp[v] = b ** p;
      return out;
    }),
  );
}

/** (log cx)^q: log of a product of powers is a sum of logs; the biggest one stays. */
export function raiseLog(cx: Cx, q: number): Cx {
  const parts: Cx = [];
  for (const m of simplify(cx)) {
    for (const v of Object.keys(m.pow)) if ((m.pow[v] ?? 0) > EPS) parts.push(mono({ log: { [v]: q } }));
    for (const v of Object.keys(m.exp)) parts.push(mono({ pow: { [v]: q } }));
    // log(log N) grows slower than anything we name: a constant here
    if (Object.keys(m.pow).length === 0 && Object.keys(m.exp).length === 0) parts.push(mono());
  }
  return parts.length > 0 ? simplify(parts) : [mono()];
}

// ---------- text ----------

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const sup = (n: number) => String(n).split('').map((c) => SUP[c] ?? c).join('');

function formatVar(m: Mono, v: string): string {
  const parts: string[] = [];
  const p = m.pow[v] ?? 0;
  if (m.fact.includes(v)) parts.push(`${v}!`);
  if (m.exp[v] !== undefined) parts.push(`${Number((m.exp[v] as number).toFixed(3))}^${v}`);
  if (same(p, 0.5)) parts.push(`√${v}`);
  else if (same(p, 1 / 3)) parts.push(`∛${v}`);
  else if (same(p, 1.5)) parts.push(`${v}√${v}`);
  else if (same(p, 1)) parts.push(minParts(v) ? `min(${(minParts(v) as string[]).join(', ')})` : v);
  else if (Number.isInteger(Math.round(p)) && same(p, Math.round(p)) && p > 1) parts.push(`${v}${sup(Math.round(p))}`);
  else if (!same(p, 0)) parts.push(`${v}^${Number(p.toFixed(3))}`);
  const q = m.log[v] ?? 0;
  if (same(q, 1)) parts.push(`log ${v}`);
  else if (!same(q, 0)) parts.push(`(log ${v})${Number.isInteger(q) ? sup(q) : `^${q}`}`);
  return parts.join(' ');
}

/** N first, then M, then the other letters alphabetically. */
function letterOrder(v: string | undefined): number {
  if (v === 'N') return -2;
  if (v === 'M') return -1;
  return v ? v.charCodeAt(0) : 0;
}

export function formatMono(m: Mono): string {
  const vs = vars(m).sort((a, b) => letterOrder(a) - letterOrder(b));
  if (vs.length === 0) return '1';
  // negative powers go under a fraction line: N/i
  const under = vs.filter((v) => (m.pow[v] ?? 0) < -EPS);
  const over = vs.filter((v) => !under.includes(v));
  const top = over.length ? over.map((v) => formatVar(m, v)).join(' × ') : '1';
  if (under.length === 0) return top;
  const bottom = under.map((v) => formatVar(mono({ pow: { [v]: -(m.pow[v] as number) } }), v)).join(' × ');
  return `${top}/${bottom}`;
}

/** "O(N² log N)", "O(N + M)", "O(1)". */
export function formatCx(cx: Cx): string {
  const terms = simplify(cx);
  if (terms.length === 0) return 'O(1)';
  // biggest-looking term first, letters in order
  const sorted = [...terms].sort((a, b) => (monoLeq(a, b) ? 1 : monoLeq(b, a) ? -1 : letterOrder(vars(a)[0]) - letterOrder(vars(b)[0])));
  return `O(${sorted.map(formatMono).join(' + ')})`;
}

const SUP_DIGITS: Record<string, string> = Object.fromEntries(Object.entries(SUP).map(([k, v]) => [v, k]));

/** Reads Big-O text written by people: "O(N log N)", "O(N²)", "O(√N)", "O(2^N)", "O(N + M)". */
export function parseCx(text: string): Cx | null {
  const m = /^\s*O\((.*)\)\s*$/.exec(text.trim());
  if (!m) return null;
  const body = (m[1] as string)
    // a log's base does not change the Big O (log₁₀N = log₂N / log₂10): log₁₀N, log_2 N, log10(N) → log N
    .replace(/log(?:[₀-₉]+|_?\d+)\s*\(?\s*([A-Za-z]\w*)\s*\)?/g, 'log $1')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (s) => `^${s.split('').map((c) => SUP_DIGITS[c]).join('')}`)
    // min(a, b) → one size token
    .replace(/min\(\s*([A-Za-z]\w*(?:\s*,\s*[A-Za-z]\w*)+)\s*\)/g, (_, list: string) => `⟨${minOf(...list.split(',').map((x) => x.trim()))}⟩`);
  const terms = body.split('+').map((t) => t.trim()).filter(Boolean);
  const out: Cx = [];
  for (const term of terms) {
    let mm = mono();
    // factors separated by spaces / × / ·, but "log N" belongs together
    const tokens = term
      .replace(/[×·*]/g, ' ')
      // log² N (another way to write (log N)²)
      .replace(/log\^(\d+)\s*(\w+)/g, 'log_$2^$1')
      .replace(/log\s+/g, 'log_')
      .replace(/\(log_(\w+)\)\^(\d+)/g, 'log_$1^$2')
      .split(/\s+/)
      .filter(Boolean);
    for (const raw of tokens) {
      let t = raw;
      let f: RegExpExecArray | null;
      if (t === '1') continue;
      if ((f = /^⟨(min\([\w,]+\))⟩$/.exec(t))) {
        mm = mulMono(mm, mono({ pow: { [f[1] as string]: 1 } }));
        continue;
      }
      if ((f = /^log_(\w+)(?:\^(\d+))?$/.exec(t))) {
        mm = mulMono(mm, mono({ log: { [f[1] as string]: Number(f[2] ?? 1) } }));
        continue;
      }
      if ((f = /^(\d+(?:\.\d+)?)\^(\w+)$/.exec(t))) {
        mm = mulMono(mm, mono({ exp: { [f[2] as string]: Number(f[1]) } }));
        continue;
      }
      if ((f = /^(\w+)!$/.exec(t))) {
        mm = mulMono(mm, mono({ fact: [f[1] as string] }));
        continue;
      }
      // N√N
      if ((f = /^([A-Za-z]\w*)√\1$/.exec(t))) {
        mm = mulMono(mm, mono({ pow: { [f[1] as string]: 1.5 } }));
        continue;
      }
      let p = 1;
      if (t.startsWith('√')) {
        p = 0.5;
        t = t.slice(1);
      } else if (t.startsWith('∛')) {
        p = 1 / 3;
        t = t.slice(1);
      }
      if ((f = /^([A-Za-z]\w*)(?:\^(\d+(?:\.\d+)?))?$/.exec(t))) {
        mm = mulMono(mm, mono({ pow: { [f[1] as string]: p * Number(f[2] ?? 1) } }));
        continue;
      }
      return null;
    }
    out.push(mm);
  }
  return simplify(out.length ? out : [mono()]);
}

/** Value of one monomial at concrete sizes (for predictions / fitting). */
export function evalMono(m: Mono, at: Record<string, number>): number {
  let x = 1;
  for (const v of vars(m)) {
    const parts = minParts(v);
    const n = parts ? Math.min(...parts.map((x) => at[x] ?? 1)) : (at[v] ?? 1);
    x *= n ** (m.pow[v] ?? 0);
    if (m.log[v]) x *= Math.max(1, Math.log2(n)) ** (m.log[v] as number);
    if (m.exp[v]) x *= (m.exp[v] as number) ** n;
    if (m.fact.includes(v)) x *= factorialApprox(n);
  }
  return x;
}

export function evalCx(cx: Cx, at: Record<string, number>): number {
  return simplify(cx).reduce((sum, m) => sum + evalMono(m, at), 0);
}

function factorialApprox(n: number): number {
  if (n > 170) return Infinity;
  let f = 1;
  for (let k = 2; k <= n; k++) f *= k;
  return f;
}

/** The same complexity with its size letters renamed (min(a, b) → min(N, M) too). */
export function renameVars(cx: Cx, rename: (v: string) => string): Cx {
  const f = (v: string) => {
    const parts = minParts(v);
    return parts ? minOf(...parts.map(rename)) : rename(v);
  };
  return cx.map((m) => {
    const out = mono();
    for (const [v, p] of Object.entries(m.pow)) out.pow[f(v)] = (out.pow[f(v)] ?? 0) + p;
    for (const [v, q] of Object.entries(m.log)) out.log[f(v)] = (out.log[f(v)] ?? 0) + q;
    for (const [v, b] of Object.entries(m.exp)) out.exp[f(v)] = (out.exp[f(v)] ?? 1) * b;
    out.fact = m.fact.map(f);
    return out;
  });
}
