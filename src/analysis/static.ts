// Method 1: static analysis (docs/COMPLEXITY.md, "the why"). Reads the syntax tree and gives a
// symbolic answer WITH REASONS, for exactly the patterns the course teaches:
//
//   loops      counted (i += c up / down to a bound that may be N, N/2, a constant or an outer
//              variable), multiplicative (i *= k, i /= k), square / cube bounds (i*i <= N),
//              while loops of the same shapes (also while(N > 0) N /= 10)
//   nesting    the inner count is SUMMED over the outer values (Σ1 = N, Σi ≈ N²/2, Σi² ≈ N³/3,
//              Σ log i ≈ N log N, Σ N/i ≈ N log N, geometric 1 + 2 + 4 + … + N ≈ 2N)
//   not reset  an inner variable that the outer loop never resets (l in Class 3, two pointers):
//              its loop runs at most its range IN TOTAL → sum, not product
//   sequence   add (keep the biggest); if / else: the more expensive branch
//   break      the answer is an UPPER BOUND (marked)
//   recursion  calls → recurrence → solution (decrease-by-constant, several calls, Master theorem),
//              with the stack depth for the space
//   space      the bytes of the variables alive at the busiest moment, like the notes
// Anything else: "not analysable statically", with the reason. Never a guess.

import type { Declarator, Expr, FunctionDecl, Param, Program, StlType, Stmt } from '../playground/ast';
import { isStl } from '../lang/ir';
import { entryBytes } from '../playground/stl';
import { TYPE_BYTES } from '../playground/interpreter';
import { add, cxEqual, cxLeq, expOf, formatCx, logOf, mentions, minOf, minParts, mono, mul, ONE, power, raise, raiseLog, simplify, substitute, vars, type Cx, type Mono } from './cx';
import { sizeRoles, type SizeRoles } from './roles';
import { constant, constValue, divide, formatPoly, isConstant, magnitude, minus, normalize, plus, polyOf, scale, setMathPow, times, usesVar, variable, type Poly } from './poly';

export interface StaticResult {
  /** null: not analysable statically. */
  time: Cx | null;
  /** true: `break` / early `return` inside a loop → the time is an upper bound. */
  upper: boolean;
  /** 'worst-case': the shape has a worst-case input of every size (Euclid's consecutive Fibonacci
   * numbers, quick sort on sorted input), so the answer is a reachable worst case. */
  kind?: 'exact' | 'worst-case' | 'upper';
  worstInput?: string | null;
  average?: string | null;
  space: Cx | null;
  /** v4: the time rests on hashing (unordered_map / unordered_set): the worst case if many keys collide. */
  hashWorst?: Cx | null;
  /** "x 4 B + y 4 B + z 8 B = 16 B → O(1)" (auxiliary space) */
  spaceFormula: string | null;
  /** Input / output / auxiliary, and the total (non-recursive code); null when not known. */
  spaceBreakdown: SpaceBreakdown | null;
  reasons: string[];
  /** Why static analysis gave up (shown to the student). */
  why: string | null;
}

class GiveUp extends Error {}

const giveUp = (line: number, text: string): never => {
  throw new GiveUp(`Line ${line}: ${text}`);
};

interface LoopFrame {
  v: string;
  kind: 'add' | 'mul' | 'div';
  /** The largest value the loop variable reaches. */
  top: Cx;
  /** The same, as written in the code ("N", "4", "N/2"): for the explanation. */
  topText: string;
  /** The variable starts at a constant (else it starts near its top, like N/2 … N). */
  fromConst: boolean;
  count: Cx;
  line: number;
  node: Stmt;
  /** Totals of inner loops whose variable this loop never resets (added once, not per round). */
  amortized: Cx[];
  /** Known variable values when the loop started. */
  envAtEntry: Map<string, Poly | null>;
  /** Where the loop variable starts. */
  start: Poly | null;
}

interface Ctx {
  program: Program;
  fn: FunctionDecl;
  env: Map<string, Poly | null>;
  loops: LoopFrame[];
  reasons: string[];
  upper: boolean;
  /** Computing the non-recursive work of this function: its self-calls cost 1. */
  self: string | null;
  callStack: string[];
  /** Counting arrays (`int cnt[1000] = {0}` only ever incremented): the sum of their cells so far. */
  countSums: Map<string, Poly>;
  /** A worst-case shape was used (see StaticResult.kind). */
  worst: { input: string; average: string | null } | null;
  /** Variables that only ever grow (i++, i += 2) after their declaration: their starting value is a floor. */
  floors: Map<string, Poly>;
  monotone: Set<string>;
  /** Counters (k++ in loops): at most this much. Only for a later loop's BOUND (x < k), never a start. */
  ceilings: Map<string, Poly>;
  /** v4-stl: the containers (parameters and locals) and their types. */
  kinds: Map<string, StlType>;
  /** Their size when made (a vector's rows for a 2D one), and a 2D container's row length. */
  sizes: Map<string, Cx | null>;
  cols: Map<string, Cx | null>;
  /** Elements added inside the code so far (push_back / insert / m[k]: the rounds of the loops around them). */
  growth: Map<string, Cx[]>;
  /** The total growth over the whole function (from a first pass), so a size used inside its own loop is right. */
  finalGrowth: Map<string, Cx> | null;
  /** Sizes of the ranges sort() is called on (its O(log N) stack). */
  sorts: Cx[];
}

// ---------- v4-stl: hashing ----------

/**
 * Each unordered_map / unordered_set operation costs a symbol `__h_<name>` (docs/STL_V4.md): O(1)
 * on average, O(size) worst case. analyzeStatic replaces it by 1 (the average) and by the
 * container's size (many collisions), and checks whether the hashing part decides the bound.
 */
const HASH = '__h_';
const hashSizes = new Map<string, Cx>();

// ---------- helpers on the syntax tree ----------

function* exprs(e: Expr): Generator<Expr> {
  yield e;
  switch (e.kind) {
    case 'unary':
    case 'cast':
      yield* exprs(e.arg);
      break;
    case 'incdec':
      yield* exprs(e.target);
      break;
    case 'binary':
    case 'logical':
      yield* exprs(e.left);
      yield* exprs(e.right);
      break;
    case 'assign':
      yield* exprs(e.target);
      yield* exprs(e.value);
      break;
    case 'ternary':
      yield* exprs(e.cond);
      yield* exprs(e.then);
      yield* exprs(e.else);
      break;
    case 'call':
      for (const a of e.args) yield* exprs(a);
      break;
    case 'index':
      yield* exprs(e.array);
      yield* exprs(e.index);
      break;
    case 'member':
    case 'deref':
      yield* exprs(e.kind === 'member' ? e.obj : e.arg);
      break;
    case 'method':
      yield* exprs(e.obj);
      for (const a of e.args) yield* exprs(a);
      break;
    case 'list':
      for (const a of e.items) yield* exprs(a);
      break;
    case 'construct':
      for (const a of e.args) yield* exprs(a);
      break;
    default:
      break;
  }
}

function* stmts(s: Stmt): Generator<Stmt> {
  yield s;
  switch (s.kind) {
    case 'block':
      for (const x of s.body) yield* stmts(x);
      break;
    case 'if':
      yield* stmts(s.then);
      if (s.else) yield* stmts(s.else);
      break;
    case 'for':
      if (s.init) yield* stmts(s.init);
      yield* stmts(s.body);
      break;
    case 'while':
    case 'dowhile':
    case 'foreach':
      yield* stmts(s.body);
      break;
    default:
      break;
  }
}

function stmtExprs(s: Stmt): Expr[] {
  switch (s.kind) {
    case 'decl':
      return s.decls.flatMap((d) => [...(d.init ? [d.init] : []), ...(d.ctor ?? []), ...(d.list ?? [])]);
    case 'foreach':
      return [s.range];
    case 'expr':
      return [s.expr];
    case 'if':
    case 'while':
    case 'dowhile':
      return [s.cond];
    case 'for':
      return [...(s.cond ? [s.cond] : []), ...(s.update ? [s.update] : [])];
    case 'return':
      return s.value ? [s.value] : [];
    default:
      return [];
  }
}

/** Every expression anywhere inside a statement. */
function allExprs(s: Stmt): Expr[] {
  return [...stmts(s)].flatMap((x) => stmtExprs(x).flatMap((e) => [...exprs(e)]));
}

/** Variables written in a statement (assignments, ++ / --, declarations). */
function writes(s: Stmt, skip: Expr | Stmt | null = null): Set<string> {
  const out = new Set<string>();
  for (const x of stmts(s)) {
    if (x === skip) continue;
    if (x.kind === 'decl') for (const d of x.decls) out.add(d.name);
    for (const e of stmtExprs(x)) {
      if (e === skip) continue;
      for (const sub of exprs(e)) {
        if (sub === skip) continue;
        if (sub.kind === 'assign' && sub.target.kind === 'var') out.add(sub.target.name);
        if (sub.kind === 'incdec' && sub.target.kind === 'var') out.add(sub.target.name);
      }
    }
  }
  return out;
}

const varsOf = (e: Expr) => new Set([...exprs(e)].filter((x): x is Expr & { kind: 'var' } => x.kind === 'var').map((x) => x.name));

// ---------- v4-stl: containers ----------

const logCx = (c: Cx): Cx => (cxEqual(c, ONE) ? ONE : raiseLog(c, 1));
const nLogCx = (c: Cx): Cx => mul(c, logCx(c));

/** A container's size now: what it was made with, plus what the code adds (all of it, after the first pass). */
function containerSize(name: string, ctx: Ctx): Cx | null {
  const window = windowSize(name, ctx);
  if (window) return window;
  const base = ctx.sizes.get(name);
  if (base === undefined || base === null) return null;
  const grown = ctx.finalGrowth?.get(name) ?? (ctx.growth.get(name)?.length ? add(...(ctx.growth.get(name) as Cx[])) : null);
  return grown ? add(base, grown) : base;
}

/**
 * A sliding window: the container drops the element that leaves the window (`m.erase(a[i - k])`),
 * so it never holds more than k + 1 keys: its size is K (docs/STL_V4.md "Space").
 */
function windowSize(name: string, ctx: Ctx): Cx | null {
  const roles = sizeRoles(ctx.fn);
  for (const e of allExprs(ctx.fn.body)) {
    if (e.kind !== 'method' || e.name !== 'erase' || e.obj.kind !== 'var' || e.obj.name !== name) continue;
    for (const x of e.args.flatMap((a) => [...exprs(a)])) {
      if (x.kind !== 'index' || x.index.kind !== 'binary' || x.index.op !== '-' || x.index.right.kind !== 'var') continue;
      const k = x.index.right.name;
      const letter = roles.windows.has(k) ? roles.letters.get(k) : undefined;
      if (letter) return power(letter);
    }
  }
  return null;
}

/** A container named by an expression: a variable, or a row of a 2D one (`g[i]`). */
function containerOf(e: Expr, ctx: Ctx): { name: string; t: StlType; size: Cx | null } | null {
  if (e.kind === 'var') {
    const t = ctx.kinds.get(e.name);
    return t ? { name: e.name, t, size: containerSize(e.name, ctx) } : null;
  }
  if (e.kind === 'index' && e.array.kind === 'var') {
    const t = ctx.kinds.get(e.array.name);
    if (t?.k === 'vector' && isStl(t.of)) return { name: `${e.array.name}[]`, t: t.of, size: ctx.cols.get(e.array.name) ?? null };
  }
  return null;
}

const needSize = (c: { name: string; size: Cx | null }, line: number): Cx => c.size ?? giveUp(line, `can't tell how big \`${c.name}\` gets`);

/** The rounds of the loops around this point (outer loop variables at their largest). */
function loopsProduct(ctx: Ctx): Cx {
  let p: Cx = ONE;
  for (const l of ctx.loops) p = mul(p, l.count);
  for (const l of ctx.loops) p = substitute(p, l.v, l.top);
  return p;
}

function grows(name: string, ctx: Ctx): void {
  if (name.endsWith('[]')) return;
  const list = ctx.growth.get(name) ?? [];
  list.push(loopsProduct(ctx));
  ctx.growth.set(name, list);
}

/** How many elements a range (first, last) covers: `v.begin(), v.end()`, `a, a + n`, `m[i].begin(), …`. */
function rangeSize(first: Expr | undefined, last: Expr | undefined, ctx: Ctx, line: number): Cx {
  const base = (e: Expr | undefined): Expr | undefined => (e?.kind === 'binary' && (e.op === '+' || e.op === '-') ? e.left : e);
  const f = base(first);
  if (f?.kind === 'method' && (f.name === 'begin' || f.name === 'end')) {
    const c = containerOf(f.obj, ctx);
    if (c) return needSize(c, line);
  }
  if (f?.kind === 'var' && last?.kind === 'binary' && last.op === '+' && last.left.kind === 'var' && last.left.name === f.name) {
    const n = polyOf(last.right, lookupIn(ctx));
    if (n) return magnitude(n) ?? ONE;
  }
  return giveUp(line, `can't tell how many elements \`${first ? ctx.program.source.slice(first.start, last?.end ?? first.end) : '…'}\` covers`);
}

/** The cost model of one STL operation (docs/STL_V4.md "Cost model additions"), or null for other nodes. */
function stlCost(x: Expr, ctx: Ctx, line: number): Cx | null {
  const hashOp = (c: { name: string; size: Cx | null }): Cx => {
    const sym = `${HASH}${c.name}`;
    hashSizes.set(sym, needSize(c, line));
    return power(sym);
  };
  const treeOp = (c: { name: string; size: Cx | null }): Cx => logCx(needSize(c, line));
  const setOrMapOp = (c: { name: string; t: StlType; size: Cx | null }): Cx => (c.t.k === 'umap' || c.t.k === 'uset' ? hashOp(c) : treeOp(c));
  if (x.kind === 'method') {
    const c = containerOf(x.obj, ctx);
    if (!c) return null;
    switch (c.t.k) {
      case 'vector':
        switch (x.name) {
          case 'push_back':
          case 'emplace_back':
            grows(c.name, ctx);
            return ONE;
          case 'insert':
          case 'emplace':
            // every element after the position moves one place: O(size)
            grows(c.name, ctx);
            ctx.reasons.push(`Line ${x.line}: \`${ctx.program.source.slice(x.start, x.end)}\` moves every element after the position one place right → O(size of ${c.name}) each time`);
            return needSize(c, line);
          case 'erase':
            ctx.reasons.push(`Line ${x.line}: \`${ctx.program.source.slice(x.start, x.end)}\` moves every element after the position one place left → O(size of ${c.name}) each time`);
            return needSize(c, line);
          case 'clear':
            return needSize(c, line);
          case 'resize':
          case 'assign': {
            const n = x.args[0] ? polyOf(x.args[0], lookupIn(ctx)) : null;
            return n ? (magnitude(n) ?? ONE) : giveUp(line, `can't tell the new size in \`${ctx.program.source.slice(x.start, x.end)}\``);
          }
          default:
            return ONE;
        }
      case 'map':
      case 'umap':
      case 'set':
      case 'uset':
        switch (x.name) {
          case 'insert':
          case 'emplace':
            grows(c.name, ctx);
            return setOrMapOp(c);
          case 'find':
          case 'count':
          case 'contains':
          case 'erase':
          case 'at':
          case 'lower_bound':
          case 'upper_bound':
            return setOrMapOp(c);
          case 'clear':
            return needSize(c, line);
          default:
            return ONE;
        }
      default:
        return ONE;
    }
  }
  if (x.kind === 'index') {
    const c = containerOf(x.array, ctx);
    if (!c || (c.t.k !== 'map' && c.t.k !== 'umap')) return null;
    grows(c.name, ctx); // m[k] adds a missing key
    return setOrMapOp(c);
  }
  if (x.kind === 'construct' && x.type.k === 'vector' || x.kind === 'construct' && (x.type.k === 'set' || x.type.k === 'map' || x.type.k === 'uset' || x.type.k === 'umap')) {
    return constructSize(x.type, x.args, ctx, line).cost;
  }
  if (x.kind === 'call' && !ctx.program.functions.some((f) => f.name === x.name)) {
    switch (x.name) {
      case 'sort': {
        const n = rangeSize(x.args[0], x.args[1], ctx, line);
        ctx.sorts.push(n);
        ctx.reasons.push(`Line ${x.line}: sort is O(N log N) for N elements → ${formatCx(nLogCx(n))}`);
        return nLogCx(n);
      }
      case 'reverse':
      case 'accumulate':
      case 'min_element':
      case 'max_element':
      case 'count':
      case 'find':
      case 'unique': {
        const n = rangeSize(x.args[0], x.args[1], ctx, line);
        ctx.reasons.push(`Line ${x.line}: \`${x.name}\` walks the whole range (a loop inside the library) → ${formatCx(n)}`);
        return n;
      }
      case 'binary_search':
      case 'lower_bound':
      case 'upper_bound':
        return logCx(rangeSize(x.args[0], x.args[1], ctx, line));
      default:
        return null;
    }
  }
  return null;
}

/** What making a container costs, and its size: `(n)`, `(n, x)`, `(first, last)`, `(other)`, `{…}`. */
function constructSize(t: StlType | { k: string }, args: readonly Expr[], ctx: Ctx, line: number): { cost: Cx; size: Cx; cols: Cx | null } {
  const sorted = t.k === 'set' || t.k === 'map';
  const a0 = args[0];
  if (!a0) return { cost: ONE, size: ONE, cols: null };
  if (a0.kind === 'list') return { cost: ONE, size: ONE, cols: null };
  const iterish = (e: Expr): boolean => (e.kind === 'method' && (e.name === 'begin' || e.name === 'end')) || (e.kind === 'binary' && iterish(e.left)) || (e.kind === 'var' && args.length === 2 && args[1]?.kind === 'binary' && args[1].left.kind === 'var' && args[1].left.name === e.name);
  if (args.length === 2 && iterish(a0)) {
    const n = rangeSize(a0, args[1], ctx, line);
    return { cost: sorted ? nLogCx(n) : n, size: n, cols: null };
  }
  const other = containerOf(a0, ctx);
  if (other && args.length === 1) {
    const n = needSize(other, line);
    return { cost: n, size: n, cols: ctx.cols.get(other.name) ?? null };
  }
  const n = polyOf(a0, lookupIn(ctx));
  if (!n) return giveUp(line, `can't tell the size \`${ctx.program.source.slice(a0.start, a0.end)}\``);
  const rows = magnitude(n) ?? ONE;
  const fill = args[1];
  if (fill?.kind === 'construct') {
    const inner = constructSize(fill.type, fill.args, ctx, line);
    return { cost: mul(rows, inner.size), size: rows, cols: inner.size };
  }
  return { cost: rows, size: rows, cols: null };
}

/** A container passed BY VALUE is copied for the call: O(its size) (docs/STL_V4.md "References and copies"). */
function copyCosts(call: Expr & { kind: 'call' }, callee: FunctionDecl, ctx: Ctx): Cx[] {
  const out: Cx[] = [];
  callee.params.forEach((p, k) => {
    const a = call.args[k];
    if (!p.stl || p.ref || p.stl.k === 'class' || !a) return;
    if (a.kind === 'list') return;
    const c = containerOf(a, ctx);
    if (!c) return;
    const n = needSize(c, call.line);
    out.push(n);
    ctx.reasons.push(`Line ${call.line}: \`${p.name}\` is passed by value: the call copies all of \`${c.name}\` → ${formatCx(n)} (use const ${p.stl.k === 'vector' ? 'vector' : p.stl.k}<…>& to avoid the copy)`);
  });
  return out;
}

/** `break` or `return` that can end THIS loop early (not inside a nested loop). */
function canStopEarly(body: Stmt, ignore: ReadonlySet<Stmt> = new Set()): boolean {
  const walk = (s: Stmt): boolean => {
    if (ignore.has(s)) return false;
    switch (s.kind) {
      case 'break':
      case 'return':
        return true;
      case 'block':
        return s.body.some(walk);
      case 'if':
        return walk(s.then) || (s.else ? walk(s.else) : false);
      case 'for':
      case 'while':
      case 'dowhile':
        // a return inside a nested loop also ends this one
        return [...stmts(s.body)].some((x) => x.kind === 'return');
      default:
        return false;
    }
  };
  return walk(body);
}

/** Is `v` assigned by a plain statement of `body` that runs before `target` in every round? */
function resetBefore(body: Stmt, target: Stmt, v: string): boolean {
  const list = body.kind === 'block' ? body.body : [body];
  for (const s of list) {
    if (s === target) return false;
    if (s.kind === 'decl' && s.decls.some((d) => d.name === v)) return true;
    if (s.kind === 'expr' && s.expr.kind === 'assign' && s.expr.op === '=' && s.expr.target.kind === 'var' && s.expr.target.name === v) return true;
    if (s.kind === 'block' && [...stmts(s)].includes(target)) return resetBefore(s, target, v);
  }
  return false;
}

// ---------- loop updates and conditions ----------

interface Update {
  v: string;
  kind: 'add' | 'mul' | 'div';
  /** add: the step (may be negative, may be a variable: j += i); mul / div: the factor. */
  step: Poly;
  text: string;
}

function parseUpdate(e: Expr, lookup: (n: string) => Poly | null): Update | null {
  if (e.kind === 'incdec' && e.target.kind === 'var') {
    return { v: e.target.name, kind: 'add', step: [{ c: e.op === '++' ? 1 : -1, pow: {} }], text: `${e.target.name}${e.op}` };
  }
  if (e.kind !== 'assign' || e.target.kind !== 'var') return null;
  const v = e.target.name;
  const other = (x: Expr) => {
    const p = polyOf(x, lookup);
    return p && !usesVar(p, v) ? p : null;
  };
  let op = e.op.slice(0, 1);
  let amount: Poly | null;
  if (e.op === '=') {
    const val = e.value;
    if (val.kind !== 'binary') return null;
    const leftIsV = val.left.kind === 'var' && val.left.name === v;
    const rightIsV = val.right.kind === 'var' && val.right.name === v;
    op = val.op;
    if (leftIsV) amount = other(val.right);
    else if (rightIsV && (op === '+' || op === '*')) amount = other(val.left);
    else return null;
  } else amount = other(e.value);
  if (!amount) return null;
  switch (op) {
    case '+':
      return { v, kind: 'add', step: amount, text: `${v} += ${formatPoly(amount)}` };
    case '-':
      return { v, kind: 'add', step: scale(amount, -1), text: `${v} -= ${formatPoly(amount)}` };
    case '*':
      return isConstant(amount) ? { v, kind: 'mul', step: amount, text: `${v} = ${v}*${formatPoly(amount)}` } : null;
    case '/':
      return isConstant(amount) ? { v, kind: 'div', step: amount, text: `${v} = ${v}/${formatPoly(amount)}` } : null;
    default:
      return null;
  }
}

interface Bound {
  op: '<' | '<=' | '>' | '>=';
  bound: Poly;
  /** v^root compared with the bound (i*i <= N → 2). */
  root: number;
}

const FLIP: Record<string, Bound['op']> = { '<': '>', '<=': '>=', '>': '<', '>=': '<=' };

/** v, v*v or v*v*v: the power, else 0. */
function vPower(e: Expr, v: string): number {
  if (e.kind === 'var') return e.name === v ? 1 : 0;
  if (e.kind === 'binary' && e.op === '*') {
    const a = vPower(e.left, v);
    const b = vPower(e.right, v);
    return a > 0 && b > 0 ? a + b : 0;
  }
  return 0;
}

/** A condition that reads array cells (`arr[i] <= arr[j]`): it depends on the DATA. */
const readsData = (e: Expr) => [...exprs(e)].some((x) => x.kind === 'index');

function parseCond(e: Expr, v: string, lookup: (n: string) => Poly | null, line: number, onData: (part: Expr) => void = () => undefined, inAnd = false): Bound[] {
  if (e.kind === 'logical' && e.op === '&&') {
    const all = [...parseCond(e.left, v, lookup, line, onData, true), ...parseCond(e.right, v, lookup, line, onData, true)];
    if (all.length === 0) giveUp(line, `the loop's condition depends only on the array's values`);
    return all;
  }
  // `&& arr[i] <= arr[j]`: an extra test on the data can only stop the loop EARLIER → upper bound
  if (inAnd && readsData(e)) {
    onData(e);
    return [];
  }
  if (e.kind !== 'binary' || !['<', '<=', '>', '>='].includes(e.op)) return giveUp(line, `the loop's condition \`${condText(e)}\` is not a simple bound on ${v}`);
  const lp = vPower(e.left, v);
  const rp = vPower(e.right, v);
  const side = lp > 0 ? e.right : rp > 0 ? e.left : null;
  if (!side || varsOf(side).has(v)) return giveUp(line, `the loop's condition is not a simple bound on ${v}`);
  const bound = polyOf(side, lookup);
  // `i < k && i < v.size()`: an unknown limit next to a known bound can only stop the loop earlier
  if (!bound && inAnd) {
    onData(e);
    return [];
  }
  if (!bound) return giveUp(line, `the loop's bound depends on values the analysis can't follow`);
  return [{ op: lp > 0 ? (e.op as Bound['op']) : (FLIP[e.op] as Bound['op']), bound, root: lp > 0 ? lp : rp }];
}

const condText = (e: Expr) => (e.kind === 'binary' ? `${e.op}` : e.kind);

/** Σ over the loop variable's values of a cost that may depend on it. */
function sumOver(cost: Cx, f: LoopFrame): Cx {
  const parts: Cx[] = [];
  for (const m of simplify(cost)) {
    const p = m.pow[f.v] ?? 0;
    const q = m.log[f.v] ?? 0;
    const rest = mono(m);
    delete rest.pow[f.v];
    delete rest.log[f.v];
    if (m.exp[f.v] !== undefined || m.fact.includes(f.v)) return giveUp(f.line, 'the work grows exponentially with the loop variable');
    let s: Cx;
    if (p === 0 && q === 0) s = f.count;
    else if (f.kind === 'add') {
      if (!f.fromConst) s = mul(f.count, mul(raise(f.top, p), raiseLog(f.top, q))); // every value is about the top
      else if (p > -1 + 1e-9) s = mul(raise(f.top, p + 1), raiseLog(f.top, q));
      else if (Math.abs(p + 1) < 1e-9) s = raiseLog(f.top, q + 1); // harmonic: Σ 1/i ≈ log
      else s = ONE;
    } else {
      // geometric values (1, 2, 4, … up to the top)
      if (p > 1e-9) s = mul(raise(f.top, p), raiseLog(f.top, q));
      else if (Math.abs(p) < 1e-9) s = raiseLog(f.top, q + 1);
      else s = ONE;
    }
    parts.push(mul([rest], s));
  }
  return add(...parts);
}

// ---------- the analysis ----------

const BYTES = TYPE_BYTES;

export function analyzeStatic(program: Program, entry: string): StaticResult {
  const reasons: string[] = [];
  const fn = program.functions.find((f) => f.name === entry);
  if (!fn) return { time: null, upper: false, space: null, spaceFormula: null, spaceBreakdown: null, reasons, why: `there is no function \`${entry}\`` };
  setMathPow(!program.functions.some((f) => f.name === 'pow'));
  // the time first: it finds how big each container gets (the space needs that)
  let result: ReturnType<typeof functionTime> | GiveUp;
  try {
    result = functionTime(program, fn, [], reasons);
  } catch (e) {
    if (!(e instanceof GiveUp)) throw e;
    result = e;
  }
  const space = spaceOf(program, fn);
  try {
    if (result instanceof GiveUp) throw result;
    const roles = sizeRoles(fn);
    const upper = result.upper;
    const worst = result.worst ?? null;
    let time = result.time;
    // a parameter that is at most a size (k ≤ n): the worst case is k = n
    for (const [p, owner] of roles.bounded) {
      const from = roles.letters.get(p) as string;
      const to = roles.letters.get(owner) as string;
      if (mentions(time, from)) {
        time = substitute(time, from, power(to));
        reasons.push(`\`${p}\` is at most \`${owner}\` (it bounds a loop over the same array) → worst case ${p} = ${owner}`);
      }
    }
    // hashing: the average (each operation O(1)) and the worst case (each operation O(size)); the
    // answer rests on hashing only when the hash operations' part is the biggest term
    let hashWorst: Cx | null = null;
    const hashVars = [...new Set(time.flatMap((m) => vars(m)).filter((v) => v.startsWith(HASH)))];
    if (hashVars.length) {
      const avg = hashVars.reduce((c, v) => substitute(c, v, ONE), time);
      const worstCx = hashVars.reduce((c, v) => substitute(c, v, mul(hashSizes.get(v) ?? ONE, ONE)), time);
      const hashPart = simplify(time.filter((m) => vars(m).some((v) => v.startsWith(HASH))).map((m) => hashVars.reduce((c, v) => substitute(c, v, ONE), [m])).flat());
      const rest = time.filter((m) => !vars(m).some((v) => v.startsWith(HASH)));
      const decides = !(rest.length > 0 && cxLeq(hashPart, rest) && !cxLeq(rest, hashPart));
      time = avg;
      if (decides) {
        hashWorst = worstCx;
        reasons.push(`unordered_map / unordered_set operations are O(1) on average (a hash table), so this is the average: ${formatCx(avg)}. If many keys land in the same bucket, each one costs O(size): ${formatCx(worstCx)} worst case`);
      } else reasons.push(`the hash table operations (O(1) on average) are not the biggest part here: ${formatCx(rest)} decides`);
    }
    const letters = new Set(roles.sizes.map((p) => roles.letters.get(p) as string));
    for (const m of time) for (const v of vars(m)) if (!letters.has(v) && !(minParts(v) ?? ['?']).every((x) => letters.has(x))) giveUp(fn.line, `the answer still depends on \`${v.replace(/__bounded$/, '')}\``);
    const kind = worst ? 'worst-case' : upper ? 'upper' : 'exact';
    return { time, upper, kind, worstInput: worst?.input ?? null, average: worst?.average ?? null, hashWorst, space: space.cx, spaceFormula: space.formula, spaceBreakdown: space.breakdown, reasons: [...new Set(reasons)], why: space.why };
  } catch (e) {
    if (e instanceof GiveUp) return { time: null, upper: false, space: space.cx, spaceFormula: space.formula, spaceBreakdown: space.breakdown, reasons, why: e.message };
    throw e;
  }
}

type Worst = { input: string; average: string | null };

/** The containers of the last analysed run of a function (their final sizes, for the space). */
const lastContainers = new WeakMap<FunctionDecl, { sizes: Map<string, Cx | null>; cols: Map<string, Cx | null>; sorts: Cx[] }>();
const recursionCache = new WeakMap<FunctionDecl, { time: Cx; depth: Cx; worst?: Worst | null; reasons: string[] } | { error: string }>();

function functionTime(program: Program, fn: FunctionDecl, callStack: string[], reasons: string[]): { time: Cx; upper: boolean; worst?: { input: string; average: string | null } | null } {
  if (callStack.includes(fn.name)) return giveUp(fn.line, `\`${fn.name}\` and another function call each other: not analysable statically`);
  const selfCalls = allExprs(fn.body).filter((e) => e.kind === 'call' && e.name === fn.name);
  if (selfCalls.length > 0) {
    const r = recursion(program, fn, callStack, reasons);
    return { time: r.time, upper: false, worst: r.worst ?? null };
  }
  const ctx = newCtx(program, fn, callStack, reasons, null);
  const time = runBody(fn.body, ctx);
  // a container passed by value to the function itself is copied when it is called
  const copies = fn.params.filter((p) => p.stl && !p.ref && p.stl.k !== 'class').map((p) => containerSize(p.name, ctx) ?? ONE);
  for (const p of fn.params.filter((q) => q.stl && !q.ref && q.stl.k !== 'class')) ctx.reasons.push(`Line ${fn.line}: \`${p.name}\` is passed by value: calling ${fn.name} copies it → ${formatCx(containerSize(p.name, ctx) ?? ONE)}`);
  lastContainers.set(fn, { sizes: new Map([...ctx.kinds.keys()].map((k) => [k, containerSize(k, ctx)])), cols: new Map(ctx.cols), sorts: [...ctx.sorts] });
  return { time: add(ONE, time, ...copies), upper: ctx.upper, worst: ctx.worst };
}

/** The value of each parameter at the start: sizes are their letter (N), the start of a range is 0,
 * values (a search key) are unknown. With `args`: the caller's values (a called function). */
export function paramEnv(fn: FunctionDecl, roles: SizeRoles = sizeRoles(fn), args: (Poly | null)[] | null = null): Map<string, Poly | null> {
  const env = new Map<string, Poly | null>();
  fn.params.forEach((p, k) => {
    if (p.stl?.k === 'vector' && !args) {
      // v.size(): the container's own size letter, or the parameter that gives its length
      const lengthParam = roles.arrayLength.get(p.name);
      const letter = lengthParam ? roles.letters.get(lengthParam) : undefined;
      if (letter) env.set(`#size:${p.name}`, variable(letter));
      const cols = roles.letters.get(`${p.name}#cols`) ?? (p.dims?.length === 2 ? letter : undefined);
      if (cols) env.set(`#cols:${p.name}`, variable(cols));
    }
    if (args) env.set(p.name, p.dims ? null : (args[k] ?? null));
    else if (p.dims || (p.type !== 'int' && p.type !== 'll')) env.set(p.name, null);
    else if (roles.range && p.name === roles.range.lo) env.set(p.name, constant(0));
    else if (roles.letters.has(p.name)) env.set(p.name, variable(roles.letters.get(p.name) as string));
    else env.set(p.name, null);
  });
  return env;
}

/** Variables that are only ever made bigger after their declaration (++, += a positive constant). */
function monotoneVars(fn: FunctionDecl): Set<string> {
  const declared = new Set<string>();
  const bad = new Set<string>();
  const grown = new Set<string>();
  for (const s of stmts(fn.body)) if (s.kind === 'decl') for (const d of s.decls) declared.add(d.name);
  for (const e of allExprs(fn.body)) {
    if (e.kind === 'incdec' && e.target.kind === 'var') (e.op === '++' ? grown : bad).add(e.target.name);
    if (e.kind === 'assign' && e.target.kind === 'var') {
      const ok = e.op === '+=' && e.value.kind === 'num' && e.value.value > 0;
      (ok ? grown : bad).add(e.target.name);
    }
  }
  return new Set([...grown].filter((v) => declared.has(v) && !bad.has(v)));
}

function newCtx(
  program: Program,
  fn: FunctionDecl,
  callStack: string[],
  reasons: string[],
  self: string | null,
  args: (Poly | null)[] | null = null,
  argBounds: ({ floor: Poly | null; ceil: Poly | null } | null)[] = [],
  argSizes: ({ size: Cx | null; cols: Cx | null } | null)[] = [],
): Ctx {
  const ctx: Ctx = {
    program, fn, env: paramEnv(fn, sizeRoles(fn), args), loops: [], reasons, upper: false, self, callStack: [...callStack, fn.name], floors: new Map(), monotone: monotoneVars(fn), ceilings: new Map(), worst: null, countSums: new Map(),
    kinds: new Map(), sizes: new Map(), cols: new Map(), growth: new Map(), finalGrowth: null, sorts: [],
  };
  // container parameters: their size letter (or the caller's container size for a helper)
  fn.params.forEach((p, k) => {
    if (!p.stl || p.stl.k === 'class') return;
    ctx.kinds.set(p.name, p.stl);
    const given = argSizes[k];
    const size = args ? (given?.size ?? null) : polyToCx(ctx.env.get(`#size:${p.name}`) ?? null);
    const cols = args ? (given?.cols ?? null) : polyToCx(ctx.env.get(`#cols:${p.name}`) ?? null);
    ctx.sizes.set(p.name, size);
    ctx.cols.set(p.name, cols);
    if (args) {
      const sp = size ? polyFromCx(size) : null;
      if (sp) ctx.env.set(`#size:${p.name}`, sp);
      const cp = cols ? polyFromCx(cols) : null;
      if (cp) ctx.env.set(`#cols:${p.name}`, cp);
    }
  });
  // a helper's parameter whose value the caller only knows within bounds (k - 1 with 0 ≤ k ≤ n)
  fn.params.forEach((p, k) => {
    const b = argBounds[k];
    if (!b || ctx.env.get(p.name)) return;
    if (b.floor) ctx.floors.set(p.name, b.floor);
    if (b.ceil) ctx.ceilings.set(p.name, b.ceil);
  });
  return ctx;
}

const polyToCx = (p: Poly | null): Cx | null => (p ? (magnitude(p) ?? ONE) : null);

/** Bounds of an argument like `k`, `k - 1`, `k + 2` from the caller's floors and ceilings. */
function argBoundsOf(e: Expr, ctx: Ctx): { floor: Poly | null; ceil: Poly | null } | null {
  const base = e.kind === 'var' ? e : e.kind === 'binary' && (e.op === '+' || e.op === '-') && e.left.kind === 'var' && e.right.kind === 'num' ? e.left : null;
  if (!base || base.kind !== 'var') return null;
  const shift = e.kind === 'binary' && e.right.kind === 'num' ? (e.op === '+' ? e.right.value : -e.right.value) : 0;
  const f = ctx.floors.get(base.name) ?? null;
  const c = ctx.ceilings.get(base.name) ?? null;
  if (!f && !c) return null;
  return { floor: f ? plus(f, constant(shift)) : null, ceil: c ? plus(c, constant(shift)) : null };
}

function lookupIn(ctx: Ctx) {
  return (name: string): Poly | null => (ctx.env.has(name) ? (ctx.env.get(name) ?? null) : null);
}

/** For a loop's bound: the value, or a counter's ceiling (x < k with k ≤ 3N runs at most 3N rounds). */
function boundLookupIn(ctx: Ctx) {
  const look = lookupIn(ctx);
  return (name: string): Poly | null => look(name) ?? ctx.ceilings.get(name) ?? null;
}

function exprCost(e: Expr, ctx: Ctx, line: number): Cx {
  const costs: Cx[] = [ONE];
  for (const x of exprs(e)) {
    const lib = stlCost(x, ctx, line);
    if (lib) costs.push(lib);
    if (x.kind !== 'call') continue;
    const callee = ctx.program.functions.find((f) => f.name === x.name);
    if (callee) costs.push(...copyCosts(x, callee, ctx));
    if (x.name === ctx.self) continue; // counted by the recurrence
    if (!callee) continue; // print, sqrt, abs, min, max, pow: cost 1
    if (ctx.callStack.includes(callee.name)) giveUp(line, `\`${callee.name}\` and another function call each other: not analysable statically`);
    const lookup = lookupIn(ctx);
    const argPolys = x.args.map((a) => polyOf(a, lookup));
    let cost: Cx;
    if (allExprs(callee.body).some((e) => e.kind === 'call' && e.name === callee.name)) {
      // a recursive helper: its own solution, with its size letters replaced by the arguments
      const sub = functionTime(ctx.program, callee, ctx.callStack, ctx.reasons);
      if (sub.upper) ctx.upper = true;
      if (sub.worst) ctx.worst ??= sub.worst;
      cost = sub.time;
      const roles = sizeRoles(callee);
      callee.params.forEach((p, k) => {
        const letter = roles.letters.get(p.name);
        if (!letter || !mentions(cost, letter)) return;
        let poly = argPolys[k] ?? null;
        // a container argument: its size
        const arg = x.args[k];
        if (p.stl && arg) {
          const c = containerOf(arg, ctx);
          poly = c?.size ? polyFromCx(c.size) : null;
        }
        if (roles.range && p.name === roles.range.hi) {
          const lo = callee.params.findIndex((q) => q.name === roles.range?.lo);
          const loPoly = lo >= 0 ? (argPolys[lo] ?? null) : constant(0);
          poly = poly && loPoly ? minus(poly, loPoly) : null;
        }
        if (!poly) giveUp(line, `can't tell how big the input of \`${x.name}(…)\` is`);
        cost = substitute(cost, letter, magnitude(poly as Poly) ?? ONE);
      });
    } else {
      // a helper: its work with the caller's values (isPrime(i) inside a loop over i costs √i per call)
      const sizes = x.args.map((a) => {
        const c = containerOf(a, ctx);
        return c ? { size: c.size, cols: ctx.cols.get(c.name) ?? null } : null;
      });
      const sub = newCtx(ctx.program, callee, ctx.callStack, ctx.reasons, null, argPolys, x.args.map((a, k) => (argPolys[k] ? null : argBoundsOf(a, ctx))), sizes);
      cost = add(ONE, runBody(callee.body, sub));
      if (sub.upper) ctx.upper = true;
      if (sub.worst) ctx.worst ??= sub.worst;
    }
    costs.push(cost);
  }
  return add(...costs);
}

function applyWrites(e: Expr, ctx: Ctx): void {
  const lookup = lookupIn(ctx);
  for (const x of exprs(e)) {
    if (x.kind === 'assign' && x.target.kind === 'var') {
      const name = x.target.name;
      const value = polyOf(x.value, lookup);
      const old = lookup(name);
      let next: Poly | null = null;
      if (x.op === '=') next = value;
      // x = y % n: unknown, but between −n and n (rotate: k = k % n)
      if (x.op === '=' && !value && x.value.kind === 'binary' && x.value.op === '%') {
        const m = polyOf(x.value.right, lookup);
        if (m) {
          ctx.ceilings.set(name, m);
          ctx.floors.set(name, scale(m, -1));
        }
      }
      else if (value && old) {
        const op = x.op.slice(0, 1);
        next = op === '+' ? normalize([...old, ...value]) : op === '-' ? minus(old, value) : null;
      }
      ctx.env.set(name, next);
    }
    if (x.kind === 'incdec' && x.target.kind === 'var') {
      const old = lookup(x.target.name);
      ctx.env.set(x.target.name, old ? normalize([...old, { c: x.op === '++' ? 1 : -1, pow: {} }]) : null);
    }
  }
}

function stmtCost(s: Stmt, ctx: Ctx): Cx {
  switch (s.kind) {
    case 'empty':
    case 'break':
    case 'continue':
      return ONE;
    case 'block': {
      const parts = s.body.map((x) => stmtCost(x, ctx));
      return add(ONE, ...parts);
    }
    case 'decl': {
      if (s.stl || s.auto) return containerDecl(s, ctx);
      const parts: Cx[] = [];
      for (const d of s.decls) {
        if (d.init) {
          parts.push(exprCost(d.init, ctx, d.line));
          applyWrites(d.init, ctx);
        }
        if (d.dims && d.list && d.list.every((x) => x.kind === 'num' && x.value === 0) && onlyIncremented(ctx.fn, d.name)) ctx.countSums.set(d.name, []);
        ctx.env.set(d.name, d.init ? polyOf(d.init, lookupIn(ctx)) : null);
        const start = ctx.env.get(d.name);
        if (start && ctx.monotone.has(d.name)) ctx.floors.set(d.name, start);
      }
      return add(ONE, ...parts);
    }
    case 'expr': {
      const c = exprCost(s.expr, ctx, s.line);
      applyWrites(s.expr, ctx);
      return c;
    }
    case 'return':
      return s.value ? exprCost(s.value, ctx, s.line) : ONE;
    case 'if': {
      const cond = exprCost(s.cond, ctx, s.line);
      const before = new Map(ctx.env);
      const thenCost = stmtCost(s.then, ctx);
      const afterThen = ctx.env;
      ctx.env = new Map(before);
      const elseCost = s.else ? stmtCost(s.else, ctx) : ONE;
      const afterElse = ctx.env;
      // after the if: values that differ between the two ways are unknown
      ctx.env = new Map(before);
      for (const k of new Set([...afterThen.keys(), ...afterElse.keys()])) {
        const a = afterThen.get(k);
        const b = afterElse.get(k);
        ctx.env.set(k, a && b && JSON.stringify(normalize(a)) === JSON.stringify(normalize(b)) ? a : null);
      }
      return add(cond, thenCost, elseCost); // the more expensive branch (Big-O: max = sum)
    }
    case 'for':
    case 'while':
    case 'dowhile':
      return loopCost(s, ctx);
    case 'foreach':
      return foreachCost(s, ctx);
  }
}

// ---------- v4-stl: statements ----------

/**
 * Runs the body twice: a first pass (its reasons thrown away) finds how much every container grows
 * in total, so a size used inside the loop that grows it (r.insert(r.begin(), x) in a loop) is the
 * whole size, not the size so far.
 */
function runBody(body: Stmt, ctx: Ctx): Cx {
  if (ctx.kinds.size > 0 || [...stmts(body)].some((x) => x.kind === 'decl' && (x.stl || x.auto))) {
    const probe: Ctx = {
      ...ctx, env: new Map(ctx.env), reasons: [], loops: [], upper: false, worst: null, floors: new Map(ctx.floors), ceilings: new Map(ctx.ceilings), countSums: new Map(ctx.countSums),
      kinds: new Map(ctx.kinds), sizes: new Map(ctx.sizes), cols: new Map(ctx.cols), growth: new Map(), finalGrowth: null, sorts: [],
    };
    try {
      stmtCost(body, probe);
      ctx.finalGrowth = new Map([...probe.growth].map(([k, v]) => [k, add(...v)]));
    } catch (e) {
      if (!(e instanceof GiveUp)) throw e;
    }
  }
  return stmtCost(body, ctx);
}

/** `vector<int> v(n, 0);`, `unordered_map<int, int> m;`, `set<int> s(a.begin(), a.end());`, `auto v2 = v;` */
function containerDecl(s: Stmt & { kind: 'decl' }, ctx: Ctx): Cx {
  const parts: Cx[] = [ONE];
  for (const d of s.decls) {
    ctx.env.set(d.name, null);
    let t: StlType | null = s.stl ?? null;
    let made: { cost: Cx; size: Cx | null; cols: Cx | null } | null;
    if (s.auto) {
      if (!d.init) continue;
      const src = containerOf(d.init, ctx);
      if (src && !s.ref) {
        // auto v2 = v: a copy
        t = src.t;
        const n = needSize(src, d.line);
        made = { cost: n, size: n, cols: ctx.cols.get(src.name) ?? null };
      } else if (d.init.kind === 'construct' && d.init.type.k !== 'greater' && d.init.type.k !== 'less') {
        t = d.init.type as StlType;
        made = constructSize(d.init.type, d.init.args, ctx, d.line);
      } else {
        parts.push(exprCost(d.init, ctx, d.line));
        applyWrites(d.init, ctx);
        if (!src) ctx.env.set(d.name, polyOf(d.init, lookupIn(ctx)));
        continue;
      }
    } else if (t?.k === 'class') continue;
    else if (d.ctor) made = constructSize(t as StlType, d.ctor, ctx, d.line);
    else if (d.list) made = { cost: ONE, size: ONE, cols: null };
    else if (d.init) {
      parts.push(exprCost(d.init, ctx, d.line));
      const src = containerOf(d.init, ctx);
      if (src) {
        const n = needSize(src, d.line);
        made = { cost: n, size: n, cols: ctx.cols.get(src.name) ?? null };
      } else if (d.init.kind === 'construct' && d.init.type.k !== 'greater' && d.init.type.k !== 'less') made = constructSize(d.init.type, d.init.args, ctx, d.line);
      else made = { cost: ONE, size: null, cols: null }; // a call's result: its size is not known here
    } else made = { cost: ONE, size: ONE, cols: null };
    if (!t || !made) continue;
    if (d.ctor) for (const a of d.ctor) parts.push(exprCost(a, ctx, d.line));
    parts.push(made.cost);
    ctx.kinds.set(d.name, t);
    ctx.sizes.set(d.name, made.size ?? null);
    ctx.cols.set(d.name, made.cols);
    const size = containerSize(d.name, ctx);
    const sp = size ? polyFromCx(size) : null;
    if (sp) ctx.env.set(`#size:${d.name}`, sp);
    else ctx.env.delete(`#size:${d.name}`);
    const cp = made.cols ? polyFromCx(made.cols) : null;
    if (cp) ctx.env.set(`#cols:${d.name}`, cp);
  }
  return add(...parts);
}

/** `for (int x : v)`: one round per element (a loop like any other: its body × the size). */
function foreachCost(s: Stmt & { kind: 'foreach' }, ctx: Ctx): Cx {
  const line = s.line;
  let rounds: Cx;
  let elem: StlType | null = null;
  let elemCols: Cx | null = null;
  const c = containerOf(s.range, ctx);
  if (c) {
    rounds = needSize(c, line);
    if (c.t.k === 'vector' && isStl(c.t.of)) {
      elem = c.t.of;
      elemCols = ctx.cols.get(c.name) ?? null;
    }
  } else if (s.range.kind === 'var') {
    // a C array: its length
    const roles = sizeRoles(ctx.fn);
    const lengthParam = roles.arrayLength.get(s.range.name);
    const letter = lengthParam ? roles.letters.get(lengthParam) : undefined;
    rounds = letter ? power(letter) : giveUp(line, `can't tell how many elements \`${s.range.name}\` has`);
  } else return giveUp(line, `can't tell what \`for (… : ${ctx.program.source.slice(s.range.start, s.range.end)})\` walks over`);
  if (canStopEarly(s.body)) {
    ctx.upper = true;
    ctx.reasons.push(`Line ${line}: \`return\` / \`break\` can stop this loop early → the count below is the worst case`);
  }
  const frame: LoopFrame = { v: s.name, kind: 'add', top: rounds, topText: '', fromConst: true, count: rounds, line, node: s, amortized: [], envAtEntry: new Map(ctx.env), start: null };
  for (const w of writes(s.body, null)) ctx.env.set(w, null);
  ctx.env.set(s.name, null);
  if (elem) {
    // for (auto& row : grid): each element is itself a container (a row)
    ctx.kinds.set(s.name, elem);
    ctx.sizes.set(s.name, elemCols);
  }
  ctx.loops.push(frame);
  const body = stmtCost(s.body, ctx);
  ctx.loops.pop();
  for (const w of writes(s.body, null)) ctx.env.set(w, null);
  const per = add(ONE, body);
  const total = add(mul(rounds, per), ...frame.amortized);
  const range = ctx.program.source.slice(s.range.start, s.range.end);
  ctx.reasons.push(`Line ${line}: \`for (… : ${range})\` visits each element once → about ${formatCx(rounds).slice(2, -1)} rounds${cxEqual(per, ONE) ? '' : `, each round about ${formatCx(per).slice(2, -1)}`} → ${formatCx(total)}`);
  return total;
}

/** A membership test `S.count(e)`, `S.find(e) != S.end()`, `S.contains(e)`: the set and the value. */
function membership(e: Expr): { set: string; arg: Expr; negated: boolean } | null {
  if (e.kind === 'unary' && e.op === '!') {
    const m = membership(e.arg);
    return m ? { ...m, negated: !m.negated } : null;
  }
  if (e.kind === 'method' && (e.name === 'count' || e.name === 'contains') && e.obj.kind === 'var' && e.args[0]) return { set: e.obj.name, arg: e.args[0], negated: false };
  if (e.kind === 'binary' && (e.op === '!=' || e.op === '==') && e.left.kind === 'method' && e.left.name === 'find' && e.left.obj.kind === 'var' && e.left.args[0] && e.right.kind === 'method' && e.right.name === 'end') {
    return { set: e.left.obj.name, arg: e.left.args[0], negated: e.op === '==' };
  }
  if (e.kind === 'binary' && e.op === '>' && e.right.kind === 'num' && e.right.value === 0) return membership(e.left);
  return null;
}

/** `x + c` / `x - c` with x a variable: [x, c]. */
function offsetOf(e: Expr): [string, number] | null {
  if (e.kind === 'var') return [e.name, 0];
  if (e.kind === 'binary' && (e.op === '+' || e.op === '-') && e.left.kind === 'var' && e.right.kind === 'num') return [e.left.name, e.op === '+' ? e.right.value : -e.right.value];
  if (e.kind === 'binary' && e.op === '+' && e.left.kind === 'var' && e.right.kind === 'var') return [e.left.name, NaN];
  return null;
}

/** Is `target` inside the then-branch of an `if` whose condition `ok` accepts, inside `s`? */
function guardedBy(s: Stmt, target: Stmt, ok: (cond: Expr) => boolean): boolean {
  for (const x of stmts(s)) if (x.kind === 'if' && ok(x.cond) && [...stmts(x.then)].includes(target)) return true;
  return false;
}

/**
 * Loops over containers (docs/STL_V4.md):
 *   while (!v.empty()) { …; v.erase(…) / v.pop_back(); }  one element removed per round → size(v) rounds
 *   while (s.count(x + len)) len++;  inside `if (!s.count(x - 1))` in a loop over s: it only runs
 *   from the start of each run, so all its rounds TOGETHER are at most size(s) (amortised, like a
 *   variable that is never reset)
 */
function containerLoop(s: LoopStmt, ctx: Ctx): Cx | null {
  if (s.kind === 'for') return null;
  const cond = s.cond;
  const line = s.line;
  const src = (e: { start: number; end: number }) => ctx.program.source.slice(e.start, e.end);
  // 1. drain: while (!v.empty()) / while (v.size() > 0)
  const drained = cond.kind === 'unary' && cond.op === '!' && cond.arg.kind === 'method' && cond.arg.name === 'empty' ? cond.arg.obj : cond.kind === 'binary' && cond.op === '>' && cond.right.kind === 'num' && cond.right.value === 0 && cond.left.kind === 'method' && cond.left.name === 'size' ? cond.left.obj : null;
  if (drained) {
    const c = containerOf(drained, ctx);
    if (!c) return null;
    const list = s.body.kind === 'block' ? s.body.body : [s.body];
    const on = (x: Expr, names: string[]) => x.kind === 'method' && x.obj.kind === 'var' && x.obj.name === c.name && names.includes(x.name);
    const removes = list.filter((x) => x.kind === 'expr' && on(x.expr, ['erase', 'pop_back'])).length;
    const deep = allExprs(s.body);
    const adds = deep.some((x) => on(x, ['push_back', 'emplace_back', 'insert', 'emplace']));
    if (removes !== 1 || adds || deep.filter((x) => on(x, ['erase', 'pop_back', 'clear'])).length !== 1) return null;
    const rounds = needSize(c, line);
    const per = bodyCost(s, ctx);
    const total = mul(rounds, per);
    ctx.reasons.push(`Line ${line}: \`${src(s).split('\n')[0]?.replace(/\s*\{\s*$/, '')}\` removes one element of ${c.name} each round → ${formatCx(rounds).slice(2, -1)} rounds${cxEqual(per, ONE) ? '' : `, each round about ${formatCx(per).slice(2, -1)}`} → ${formatCx(total)}`);
    return total;
  }
  // 2. a run from its start: while (s.count(x + len)) len++;
  const m = membership(cond);
  const outer = ctx.loops.at(-1);
  if (!m || m.negated || !outer) return null;
  const arg = m.arg;
  if (arg.kind !== 'binary' || arg.op !== '+' || arg.left.kind !== 'var' || arg.right.kind !== 'var') return null;
  const x = arg.left.name;
  const counter = arg.right.name;
  const body = s.body.kind === 'block' ? s.body.body : [s.body];
  const steps = body.every((b) => b.kind === 'expr' && b.expr.kind === 'incdec' && b.expr.target.kind === 'var' && b.expr.target.name === counter && b.expr.op === '++');
  if (!steps || body.length !== 1) return null;
  const startOfRun = (c0: Expr) => {
    const g = membership(c0);
    const o = g ? offsetOf(g.arg) : null;
    return g !== null && g.negated && g.set === m.set && o !== null && o[0] === x && o[1] === -1;
  };
  if (outer.v !== x || !guardedBy(outer.node.kind === 'foreach' ? outer.node.body : outer.node, s, startOfRun)) return null;
  const c = containerOf({ ...cond, kind: 'var', name: m.set } as Expr, ctx);
  if (!c) return null;
  const total = needSize(c, line);
  const each = add(ONE, stmtCost(s.body, ctx), exprCost(cond, ctx, line));
  outer.amortized.push(mul(total, each));
  ctx.reasons.push(`Line ${line}: \`${src(cond)}\` only runs from the start of a run (\`${x} - 1\` is not in ${m.set}), so over the whole loop on line ${outer.line} its rounds add up to at most the size of ${m.set} → ${formatCx(total)} in total (amortised: sum, not product)`);
  return ONE;
}

// ---------- more loop shapes (analyzer v2) ----------

type LoopStmt = Stmt & { kind: 'for' | 'while' | 'dowhile' };

/** Every way through `s` either ends the loop (return / break) or does something `ok` accepts. */
function covers(s: Stmt, ok: (e: Expr) => boolean): boolean {
  switch (s.kind) {
    case 'return':
    case 'break':
      return true;
    case 'block':
      return s.body.some((x) => covers(x, ok));
    case 'if':
      return covers(s.then, ok) && s.else !== null && covers(s.else, ok);
    case 'expr':
      return [...exprs(s.expr)].some(ok);
    case 'decl':
      return s.decls.some((d) => d.init !== null && [...exprs(d.init)].some(ok));
    default:
      return false; // a nested loop may not run at all
  }
}

/** Expressions of a loop body, without the loops inside it. */
function bodyExprsShallow(body: Stmt): Expr[] {
  const out: Expr[] = [];
  const walk = (s: Stmt) => {
    if (s.kind === 'for' || s.kind === 'while' || s.kind === 'dowhile') return;
    out.push(...stmtExprs(s).flatMap((e) => [...exprs(e)]));
    if (s.kind === 'block') s.body.forEach(walk);
    if (s.kind === 'if') {
      walk(s.then);
      if (s.else) walk(s.else);
    }
  };
  walk(body);
  return out;
}

/** How `v` is changed in an expression: +1 / +c (up), −1 / −c (down), anything else. */
function moveOf(e: Expr, v: string): 'up' | 'down' | 'other' | null {
  if (e.kind === 'incdec' && e.target.kind === 'var' && e.target.name === v) return e.op === '++' ? 'up' : 'down';
  if (e.kind === 'assign' && e.target.kind === 'var' && e.target.name === v) {
    if ((e.op === '+=' || e.op === '-=') && e.value.kind === 'num' && e.value.value > 0) return e.op === '+=' ? 'up' : 'down';
    return 'other';
  }
  return null;
}

/** An array that is only ever changed by `a[…]++` (a counting array). */
function onlyIncremented(fn: FunctionDecl, name: string): boolean {
  const isIt = (e: Expr) => e.kind === 'index' && e.array.kind === 'var' && e.array.name === name;
  return allExprs(fn.body).every((e) => (e.kind === 'assign' ? !isIt(e.target) : e.kind === 'incdec' ? !isIt(e.target) || e.op === '++' : true));
}

const hasContinue = (body: Stmt) => [...stmts(body)].some((x) => x.kind === 'continue');

/** A Big-O count as a polynomial with coefficient 1 (for counters like k in merge); null with logs. */
function polyFromCx(cx: Cx): Poly | null {
  const out: Poly = [];
  for (const m of cx) {
    if (Object.keys(m.log).length || Object.keys(m.exp).length || m.fact.length) return null;
    out.push({ c: 1, pow: { ...m.pow } });
  }
  return out;
}

/** After a top-level loop: a counter (k++ in its body) has grown by at most the loop's rounds. */
function countersAfter(s: LoopStmt, count: Cx, ctx: Ctx, before: Map<string, Poly | null>): void {
  if (ctx.loops.length > 0) return;
  const shallow = bodyExprsShallow(s.body);
  // counting arrays: each round adds at most its increments to the sum of the cells
  for (const [name, sum] of ctx.countSums) {
    const ups = shallow.filter((e) => e.kind === 'incdec' && e.op === '++' && e.target.kind === 'index' && e.target.array.kind === 'var' && e.target.array.name === name).length;
    const deep = allExprs(s.body).filter((e) => e.kind === 'incdec' && e.target.kind === 'index' && e.target.array.kind === 'var' && e.target.array.name === name).length;
    if (ups === 0) continue;
    const rounds = polyFromCx(count);
    if (deep !== ups || !rounds) ctx.countSums.delete(name);
    else ctx.countSums.set(name, plus(sum, scale(rounds, ups)));
  }
  const deep = allExprs(s.body);
  for (const name of ctx.monotone) {
    const ups = shallow.filter((e) => moveOf(e, name) === 'up').length;
    if (ups === 0 || deep.filter((e) => moveOf(e, name) !== null).length !== ups) continue;
    // its exact value is unknown now (it may not move every round); it is at most old + rounds
    const old = before.get(name) ?? ctx.ceilings.get(name) ?? null;
    const rounds = polyFromCx(count);
    ctx.env.set(name, null);
    if (old && rounds) ctx.ceilings.set(name, plus(old, scale(rounds, ups)));
    else ctx.ceilings.delete(name);
  }
}

/** What a variable holds after straight-line code, as text over the starting values (only % and copies). */
function symbolic(body: Stmt, names: Set<string>): Map<string, string> | null {
  const sym = new Map<string, string>([...names].map((n) => [n, n]));
  const val = (e: Expr): string | null => {
    if (e.kind === 'var') return sym.get(e.name) ?? null;
    if (e.kind === 'binary' && e.op === '%') {
      const l = val(e.left);
      const r = val(e.right);
      return l && r ? `(${l}%${r})` : null;
    }
    return null;
  };
  const list = body.kind === 'block' ? body.body : [body];
  for (const s of list) {
    if (s.kind === 'decl') {
      for (const d of s.decls) {
        if (!d.init) return null;
        const v = val(d.init);
        if (v === null) return null;
        sym.set(d.name, v);
      }
    } else if (s.kind === 'expr' && s.expr.kind === 'assign' && s.expr.op === '=' && s.expr.target.kind === 'var') {
      const v = val(s.expr.value);
      if (v === null) return null;
      sym.set(s.expr.target.name, v);
    } else if (s.kind === 'expr' && s.expr.kind === 'assign' && s.expr.op === '%=' && s.expr.target.kind === 'var') {
      const l = sym.get(s.expr.target.name);
      const r = val(s.expr.value);
      if (!l || !r) return null;
      sym.set(s.expr.target.name, `(${l}%${r})`);
    } else return null;
  }
  return sym;
}

/** `while (b != 0) { t = a % b; a = b; b = t; }` (any order of copies): Euclid's algorithm. */
function euclidLoop(cond: Expr, body: Stmt): { a: string; b: string } | null {
  if (cond.kind !== 'binary' || cond.left.kind !== 'var' || cond.right.kind !== 'num' || cond.right.value !== 0 || (cond.op !== '!=' && cond.op !== '>')) return null;
  const b = cond.left.name;
  const vars = new Set([...varsOf(cond), ...writes(body, null)]);
  for (const a of vars) {
    if (a === b) continue;
    const sym = symbolic(body, new Set([a, b]));
    if (sym && sym.get(b) === `(${a}%${b})` && sym.get(a) === b) return { a, b };
  }
  return null;
}

/** `c < cnt[v]` with cnt a counting array, v the outer loop's variable, c counting up from 0 by 1. */
function countedBound(cond: Expr, v: string, start: Poly, update: Update, outer: LoopFrame | null, ctx: Ctx): { total: Cx; sum: Poly; array: string; text: string } | null {
  if (!outer || outer.kind !== 'add' || update.kind !== 'add' || !isConstant(update.step) || constValue(update.step) !== 1 || !isConstant(start) || constValue(start) !== 0) return null;
  if (cond.kind !== 'binary' || (cond.op !== '<' && cond.op !== '<=') || cond.left.kind !== 'var' || cond.left.name !== v) return null;
  const b = cond.right;
  if (b.kind !== 'index' || b.array.kind !== 'var' || b.index.kind !== 'var' || b.index.name !== outer.v) return null;
  const sum = ctx.countSums.get(b.array.name);
  if (!sum) return null;
  const total = magnitude(cond.op === '<=' ? plus(sum, outer.count.length ? constant(1) : constant(0)) : sum) ?? ONE;
  return { total, sum, array: b.array.name, text: `${b.array.name}[${b.index.name}]` };
}

/** `if (j == i) break;` at the top of a counting loop: the loop also stops when j reaches i. */
function breakAsBound(s: LoopStmt, v: string, start: Poly, update: Update, ctx: Ctx): { bounds: Bound[]; handled: Set<Stmt> } {
  const out = { bounds: [] as Bound[], handled: new Set<Stmt>() };
  if (update.kind !== 'add' || !isConstant(update.step) || constValue(update.step) !== 1 || !isConstant(start)) return out;
  const list = s.body.kind === 'block' ? s.body.body : [s.body];
  const written = writes(s.body, null);
  for (const x of list) {
    if (x.kind !== 'if' || x.else) continue;
    const then = x.then.kind === 'block' && x.then.body.length === 1 ? (x.then.body[0] as Stmt) : x.then;
    if (then.kind !== 'break') continue;
    const c = x.cond;
    if (c.kind !== 'binary' || !['==', '>=', '>'].includes(c.op) || c.left.kind !== 'var' || c.left.name !== v) continue;
    if (readsData(c.right) || [...varsOf(c.right)].some((n) => written.has(n))) continue;
    const e = polyOf(c.right, lookupIn(ctx));
    if (!e) continue;
    if (c.op === '==') {
      // j == E stops the loop only if j really reaches E: E at least where j starts
      const s0 = constValue(start);
      const outer = c.right.kind === 'var' ? ctx.loops.find((l) => l.v === (c.right as Expr & { kind: 'var' }).name) : undefined;
      const reaches = isConstant(e) ? constValue(e) >= s0 : outer !== undefined && outer.kind === 'add' && outer.start !== null && isConstant(outer.start) && constValue(outer.start) >= s0;
      if (!reaches) continue;
    }
    out.bounds.push({ op: c.op === '>' ? '<=' : '<', bound: e, root: 1 });
    out.handled.add(x);
    ctx.reasons.push(`Line ${x.line}: \`if (${v} ${c.op} …) break;\` also stops the loop when ${v} reaches ${formatPoly(e)} (a bound, not an early exit)`);
  }
  return out;
}

/** The loop's per-round cost with the given variables unknown (they change every round). */
function bodyCost(s: LoopStmt, ctx: Ctx): Cx {
  const written = writes(s.body, null);
  for (const w of written) ctx.env.set(w, null);
  const body = stmtCost(s.body, ctx);
  for (const w of written) ctx.env.set(w, null);
  return add(ONE, body);
}

function specialLoop(s: LoopStmt, ctx: Ctx): Cx | null {
  const cond = s.kind === 'for' ? s.cond : s.cond;
  if (!cond || hasContinue(s.body) || (s.kind === 'for' && (s.init !== null || s.update !== null))) return null;
  const lookup = lookupIn(ctx);
  const line = s.line;
  const finish = (count: Cx, reason: string, upperWhy: string | null): Cx => {
    if (canStopEarly(s.body)) {
      ctx.upper = true;
      ctx.reasons.push(`Line ${line}: \`return\` / \`break\` can stop this loop early → the count below is the worst case${upperWhy ? ` (${upperWhy})` : ''}`);
    }
    const before = new Map(ctx.env);
    // the body is read once, outside ctx.loops: what it adds to a container (push_back) happens
    // every round, so it is scaled by the rounds (merge's temp gets about N elements, not 3)
    const grownBefore = new Map([...ctx.growth].map(([k, v]) => [k, v.length]));
    const per = bodyCost(s, ctx);
    for (const [k, list] of ctx.growth) {
      const from = grownBefore.get(k) ?? 0;
      for (let i = from; i < list.length; i++) list[i] = mul(list[i] as Cx, count);
    }
    const total = mul(count, per);
    ctx.reasons.push(`Line ${line}: ${reason}${cxEqual(per, ONE) ? '' : `, each round about ${formatCx(per).slice(2, -1)}`} → ${formatCx(total)}`);
    countersAfter(s, count, ctx, before);
    return total;
  };
  const deep = allExprs(s.body);

  // (d) Euclid: each round b becomes a % b and a becomes the old b → about log b rounds (worst case:
  //     two consecutive Fibonacci numbers)
  const euclid = euclidLoop(cond, s.body);
  if (euclid) {
    const b0 = lookup(euclid.b);
    if (b0) {
      const size = magnitude(b0) ?? ONE;
      ctx.worst ??= { input: 'two consecutive Fibonacci numbers, like gcd(89, 55)', average: null };
      return finish(cxEqual(size, ONE) ? ONE : raiseLog(size, 1), `each round \`${euclid.b}\` becomes \`${euclid.a} % ${euclid.b}\` (Euclid): the remainders at least halve every two rounds → about log ${formatCx(size).slice(2, -1)} rounds`, null);
    }
  }

  // (a) a shrinking range: while (lo <= hi) { mid = (lo+hi)/2; … lo = mid + 1 / hi = mid − 1 / return }
  if (cond.kind === 'binary' && (cond.op === '<=' || cond.op === '<') && cond.left.kind === 'var' && cond.right.kind === 'var') {
    const lo = cond.left.name;
    const hi = cond.right.name;
    const midDef = [...stmts(s.body)]
      .flatMap((x) => (x.kind === 'decl' ? x.decls.filter((d) => d.init).map((d) => ({ name: d.name, value: d.init as Expr })) : x.kind === 'expr' && x.expr.kind === 'assign' && x.expr.op === '=' && x.expr.target.kind === 'var' ? [{ name: x.expr.target.name, value: x.expr.value }] : []))
      .find((d) => {
        const names = varsOf(d.value);
        return names.has(lo) && names.has(hi) && [...exprs(d.value)].some((e) => e.kind === 'binary' && ((e.op === '/' && e.right.kind === 'num' && e.right.value === 2) || (e.op === '>>' && e.right.kind === 'num' && e.right.value === 1)));
      });
    if (midDef) {
      const mid = midDef.name;
      const isMid = (e: Expr, sign: 1 | -1) =>
        (e.kind === 'var' && e.name === mid && cond.op === '<') ||
        (e.kind === 'binary' && e.op === (sign === 1 ? '+' : '-') && e.left.kind === 'var' && e.left.name === mid && e.right.kind === 'num' && e.right.value >= 1);
      const moves = deep.filter((e) => (e.kind === 'assign' || e.kind === 'incdec') && e.target.kind === 'var' && (e.target.name === lo || e.target.name === hi));
      const allGood = moves.length > 0 && moves.every((e) => e.kind === 'assign' && e.op === '=' && ((e.target as Expr & { kind: 'var' }).name === lo ? isMid(e.value, 1) : isMid(e.value, -1)));
      const midWrites = deep.filter((e) => e.kind === 'assign' && e.target.kind === 'var' && e.target.name === mid).length + [...stmts(s.body)].filter((x) => x.kind === 'decl' && x.decls.some((d) => d.name === mid)).length;
      if (allGood && midWrites === 1 && covers(s.body, (e) => moves.includes(e))) {
        const a = lookup(lo);
        const b = lookup(hi);
        if (!a || !b) giveUp(line, `can't tell where the range ${lo}…${hi} starts`);
        const size = magnitude(minus(b as Poly, a as Poly)) ?? ONE;
        const count = cxEqual(size, ONE) ? ONE : raiseLog(size, 1);
        return finish(count, `the range ${lo}…${hi} halves each round (${mid} is its middle; ${lo} = ${mid} + 1 or ${hi} = ${mid} − 1) → about log₂${formatCx(size).slice(2, -1)} rounds`, 'the key is not found');
      }
    }
  }

  // (b) two pointers moving towards each other: while (i < j) { … i++ … j-- … }
  if (cond.kind === 'binary' && (cond.op === '<' || cond.op === '<=') && cond.left.kind === 'var' && cond.right.kind === 'var' && cond.left.name !== cond.right.name) {
    const i = cond.left.name;
    const j = cond.right.name;
    const movesI = deep.map((e) => moveOf(e, i)).filter((m) => m !== null);
    const movesJ = deep.map((e) => moveOf(e, j)).filter((m) => m !== null);
    const declared = [...stmts(s.body)].some((x) => x.kind === 'decl' && x.decls.some((d) => d.name === i || d.name === j));
    if (!declared && movesI.length > 0 && movesJ.length > 0 && movesI.every((m) => m === 'up') && movesJ.every((m) => m === 'down') && covers(s.body, (e) => moveOf(e, i) === 'up' || moveOf(e, j) === 'down')) {
      // the start of i at least its floor, j at most its ceiling (a helper called with k - 1, 0 ≤ k ≤ n)
      const a = lookup(i) ?? ctx.floors.get(i) ?? null;
      const b = lookup(j) ?? ctx.ceilings.get(j) ?? null;
      if (a && b) {
        const size = magnitude(minus(b, a)) ?? ONE;
        return finish(size, `\`${i}\` only goes up and \`${j}\` only goes down, at least one of them every round → together at most ${formatPoly(minus(b, a))} moves → about ${formatCx(size).slice(2, -1)} rounds`, null);
      }
    }
  }

  // (c) pointers that only move forward: while (i < n && j < m) { … i++ or j++ … }, and leftovers
  const conjuncts: Expr[] = [];
  const split = (e: Expr): void => {
    if (e.kind === 'logical' && e.op === '&&') {
      split(e.left);
      split(e.right);
    } else conjuncts.push(e);
  };
  split(cond);
  const bounds: { v: string; bound: Poly; op: string }[] = [];
  let dataStop = false;
  for (const c of conjuncts) {
    if (readsData(c)) {
      dataStop = true;
      continue;
    }
    if (c.kind !== 'binary' || (c.op !== '<' && c.op !== '<=') || c.left.kind !== 'var') return null;
    const b = polyOf(c.right, boundLookupIn(ctx));
    if (!b) return null;
    bounds.push({ v: c.left.name, bound: b, op: c.op });
  }
  if (bounds.length === 0) return null;
  const names = bounds.map((b) => b.v);
  const written = writes(s.body, null);
  if ([...new Set(conjuncts.flatMap((c) => [...varsOf(c)]))].some((n) => !names.includes(n) && written.has(n) && !readsData(cond))) return null;
  for (const b of bounds) if ([...varsOf(conjuncts.find((c) => c.kind === 'binary' && c.left.kind === 'var' && c.left.name === b.v) as Expr)].some((n) => n !== b.v && written.has(n))) return null;
  const allMoves = names.flatMap((n) => deep.map((e) => moveOf(e, n)).filter((m) => m !== null));
  if (allMoves.length === 0 || allMoves.some((m) => m !== 'up')) return null;
  // only take over loops the classic counting can't do: two or more pointers, or an update inside an expression / a branch
  const simple = names.length === 1 && (s.body.kind === 'block' ? s.body.body : [s.body]).some((x) => x.kind === 'expr' && moveOf(x.expr, names[0] as string) === 'up') && allMoves.length === 1 && lookup(names[0] as string) !== null;
  if (simple || !covers(s.body, (e) => names.some((n) => moveOf(e, n) === 'up'))) return null;
  let sum: Poly = [];
  let fromFloor = false;
  for (const b of bounds) {
    let start = lookup(b.v);
    if (!start) {
      // not reset inside an outer loop: the classic "sum, not product" reasoning handles it
      if (ctx.loops.length > 0) return null;
      start = ctx.floors.get(b.v) ?? null;
      fromFloor = true;
    }
    if (!start) return null;
    sum = plus(sum, b.op === '<=' ? plus(minus(b.bound, start), constant(1)) : minus(b.bound, start));
  }
  const count = magnitude(sum) ?? ONE;
  if (dataStop) ctx.upper = true;
  const who = names.map((n) => `\`${n}\``).join(' and ');
  return finish(
    count,
    `${who} only move${names.length === 1 ? 's' : ''} forward (at least one step every round${fromFloor ? `, from where ${names.length === 1 ? 'it' : 'they'} stopped` : ''}) → at most ${formatPoly(sum)} rounds in total → about ${formatCx(count).slice(2, -1)}`,
    dataStop ? 'the condition also tests the array' : null,
  );
}

function loopCost(s: Stmt & { kind: 'for' | 'while' | 'dowhile' }, ctx: Ctx): Cx {
  const onContainer = containerLoop(s, ctx);
  if (onContainer) return onContainer;
  const special = specialLoop(s, ctx);
  if (special) return special;
  const line = s.line;
  const lookup = lookupIn(ctx);
  // 1. the loop variable, its start and its update
  let update: Update | null = null;
  let updateNode: Expr | Stmt | null = null;
  let start: Poly | null = null;
  let startKnown = false;
  if (s.kind === 'for') {
    if (s.init?.kind === 'decl' && s.init.decls.length === 1 && s.init.decls[0]?.init) {
      const d = s.init.decls[0];
      start = polyOf(d.init as Expr, lookup);
      startKnown = true;
      if (s.update) update = parseUpdate(s.update, lookup);
      if (update && update.v !== d.name) update = null;
    } else if (s.init?.kind === 'expr' && s.init.expr.kind === 'assign' && s.init.expr.op === '=' && s.init.expr.target.kind === 'var') {
      start = polyOf(s.init.expr.value, lookup);
      startKnown = true;
      if (s.update) update = parseUpdate(s.update, lookup);
      if (update && update.v !== s.init.expr.target.name) update = null;
    } else if (!s.init && s.update) {
      update = parseUpdate(s.update, lookup);
    }
    updateNode = s.update;
    if (!s.cond) giveUp(line, 'this loop has no condition: it never stops by itself');
  } else {
    const body = s.body.kind === 'block' ? s.body.body : [s.body];
    const candidates = varsOf(s.cond);
    for (const x of body) {
      if (x.kind !== 'expr') continue;
      const u = parseUpdate(x.expr, lookup);
      if (u && candidates.has(u.v)) {
        update = u;
        updateNode = x;
        break;
      }
    }
  }
  if (!update) return giveUp(line, 'the loop variable does not change in a simple way (like i++, i = i*2 or i = i/2)');
  const v = update.v;
  if (writes(s.body, updateNode).has(v)) giveUp(line, `\`${v}\` is also changed inside the loop body, so the rounds can't be counted exactly`);
  const cond = s.kind === 'for' ? (s.cond as Expr) : s.cond;
  if ([...exprs(cond)].some((x) => x.kind === 'call')) giveUp(line, 'the loop condition calls a function');

  // 2. reset or not? (a while-loop variable set before the outer loop and never again)
  const outer = ctx.loops.at(-1) ?? null;
  let amortize = false;
  if (!startKnown) {
    if (outer && !resetBefore(outer.node.kind === 'for' || outer.node.kind === 'while' || outer.node.kind === 'dowhile' ? outer.node.body : outer.node, s, v)) {
      // every further loop out must reset it, or this "sum, not product" reasoning would be wrong
      for (const far of ctx.loops.slice(0, -1)) {
        const farBody = far.node.kind === 'for' || far.node.kind === 'while' || far.node.kind === 'dowhile' ? far.node.body : far.node;
        if (!resetBefore(farBody, far.node, v)) giveUp(line, `\`${v}\` is never reset by two loops around it: not analysable statically`);
      }
      amortize = true;
      start = outer.envAtEntry.get(v) ?? null;
    } else start = lookup(v);
  }
  if (!start) return giveUp(line, `can't tell what value \`${v}\` starts with`);

  // 2b. `for (c = 0; c < cnt[v]; c++)` inside `for (v …)`: over the whole outer loop it runs
  //     the sum of cnt's cells, which the counting loop made (every value counted once → N)
  const counted = countedBound(cond, v, start, update, outer, ctx);
  if (counted && outer) {
    const each = bodyCost(s, ctx);
    let total = counted.total;
    for (const l of ctx.loops) total = substitute(total, l.v, l.top);
    outer.amortized.push(mul(total, each));
    ctx.reasons.push(`Line ${line}: \`${v}\` goes up to \`${counted.text}\`; over the whole loop on line ${outer.line} that adds up to the sum of \`${counted.array}\`, at most ${formatPoly(counted.sum)} (each value was counted once) → ${formatCx(total)} in total (sum, not product)`);
    return ONE;
  }

  // 3. the bound(s)
  let dataStop = false;
  const bounds = parseCond(cond, v, boundLookupIn(ctx), line, () => {
    dataStop = true;
  });
  const breakBounds = breakAsBound(s, v, start, update, ctx);
  bounds.push(...breakBounds.bounds);
  if (bounds.length === 0) giveUp(line, `the loop's condition depends only on the array's values`);
  const boundVars = new Set([...varsOf(cond)].filter((n) => n !== v));
  for (const w of writes(s.body, updateNode)) if (boundVars.has(w)) giveUp(line, `\`${w}\` (in the loop's condition) changes inside the loop`);

  const increasing = update.kind === 'mul' || (update.kind === 'add' && constValue(update.step) > 0 && isConstant(update.step)) || (update.kind === 'add' && !isConstant(update.step));
  const counts: { count: Cx; top: Cx; topText: string; fromConst: boolean; reason: string }[] = [];
  for (const b of bounds) {
    const upward = b.op === '<' || b.op === '<=';
    if (upward !== increasing) giveUp(line, `\`${v}\` moves away from its bound: the loop would never stop (or never start)`);
    if (update.kind === 'add' && increasing) {
      if (b.root > 1) {
        if (!isConstant(start)) giveUp(line, `${v}^${b.root} bound with a start that is not a constant`);
        const top = raise(magnitude(b.bound) ?? ONE, 1 / b.root);
        counts.push({ count: top, top, topText: formatCx(top).slice(2, -1), fromConst: true, reason: `${b.root === 2 ? `${v}*${v}` : `${v}*${v}*${v}`} ${b.op} ${formatPoly(b.bound)} → ${v} stops at ${formatCx(top).slice(2, -1)} → ${roundsText(top, exactRounds(start, b, update))}` });
        continue;
      }
      const per = divide(minus(b.bound, start), update.step);
      if (!per) giveUp(line, 'the step size is not simple');
      const count = magnitude(per as Poly) ?? ONE;
      const top = magnitude(b.bound) ?? ONE;
      counts.push({ count, top, topText: formatPoly(b.bound), fromConst: isConstant(start), reason: `${v} goes from ${formatPoly(start)} up to ${formatPoly(b.bound)}${formatPoly(update.step) === '1' ? '' : ` in steps of ${formatPoly(update.step)}`} → ${roundsText(count, exactRounds(start, b, update))}` });
    } else if (update.kind === 'add') {
      if (b.root > 1) giveUp(line, 'a shrinking loop with a squared bound');
      const per = divide(minus(start, b.bound), scale(update.step, -1));
      if (!per) giveUp(line, 'the step size is not simple');
      const count = magnitude(per as Poly) ?? ONE;
      const top = magnitude(start) ?? ONE;
      counts.push({ count, top, topText: formatPoly(start), fromConst: isConstant(b.bound), reason: `${v} goes from ${formatPoly(start)} down to ${formatPoly(b.bound)} → ${roundsText(count, exactRounds(start, b, update))}` });
    } else if (update.kind === 'mul') {
      if (isConstant(start) && constValue(start) <= 0) giveUp(line, `${v} starts at ${formatPoly(start)}, and ${v}*${formatPoly(update.step)} stays ${formatPoly(start)}: the loop never ends`);
      if (b.root > 1) giveUp(line, 'a doubling loop with a squared bound');
      const ratio = divide(b.bound, start);
      if (!ratio) giveUp(line, 'the start value is not simple');
      const grows = magnitude(ratio as Poly);
      const count = grows && !cxEqual(grows, ONE) ? raiseLog(grows, 1) : ONE;
      const top = magnitude(b.bound) ?? ONE;
      counts.push({ count, top, topText: formatPoly(b.bound), fromConst: true, reason: cxEqual(count, ONE) ? `${v} is multiplied by ${formatPoly(update.step)} each round up to ${formatPoly(b.bound)} → ${roundsText(count, exactRounds(start, b, update))}` : `${v} ${constValue(update.step) === 2 ? 'doubles' : `is multiplied by ${formatPoly(update.step)}`} each round up to ${formatPoly(b.bound)} → about log${subscript(constValue(update.step))}${formatPoly(b.bound)} rounds` });
    } else {
      if (b.root > 1) giveUp(line, 'a halving loop with a squared bound');
      const floor = isConstant(b.bound) && constValue(b.bound) <= 1 ? [{ c: 1, pow: {} }] : b.bound;
      const ratio = divide(start, floor);
      if (!ratio) giveUp(line, 'the bound is not simple');
      const grows = magnitude(ratio as Poly);
      const count = grows && !cxEqual(grows, ONE) ? raiseLog(grows, 1) : ONE;
      const top = magnitude(start) ?? ONE;
      counts.push({ count, top, topText: formatPoly(start), fromConst: true, reason: `${v} ${constValue(update.step) === 2 ? 'halves' : `is divided by ${formatPoly(update.step)}`} each round, starting from ${formatPoly(start)} → about log${subscript(constValue(update.step))}${formatPoly(start)} rounds` });
    }
  }
  // several bounds (j < N && j <= i): the smallest one stops the loop. An outer loop variable is
  // at most its top (i ≤ N), so "i" counts as smaller than "N" when the top of i is N.
  const atMostTop = (cx: Cx) => ctx.loops.reduce((c, l) => substitute(c, l.v, l.top), cx);
  const smaller = (x: Cx, y: Cx) => cxLeq(atMostTop(x), y) || cxLeq(x, y);
  let chosen = counts[0] as (typeof counts)[number];
  for (const c of counts.slice(1)) {
    if (smaller(c.count, chosen.count)) chosen = c;
    else if (!smaller(chosen.count, c.count)) {
      // `i<=a && i<=b` with two different sizes: the loop runs min(a, b) times
      const single = (x: Cx) => (x.length === 1 && vars(x[0] as Mono).length === 1 && Math.abs(((x[0] as Mono).pow[vars(x[0] as Mono)[0] as string] ?? 0) - 1) < 1e-9 ? (vars(x[0] as Mono)[0] as string) : null);
      const va = single(chosen.count);
      const vb = single(c.count);
      if (!va || !vb || va === vb || minParts(va) || minParts(vb)) giveUp(line, `two bounds (${bounds.map((b) => formatPoly(b.bound)).join(' and ')}) that can't be compared`);
      const both = power(minOf(va as string, vb as string));
      chosen = { count: both, top: both, topText: `min(${va}, ${vb})`, fromConst: chosen.fromConst && c.fromConst, reason: `${chosen.reason.split(' → ')[0]}, and also ${c.reason.split(' → ')[0]}: it stops at the smaller one → about min(${va}, ${vb}) rounds` };
    }
  }

  if (canStopEarly(s.body, breakBounds.handled)) {
    ctx.upper = true;
    ctx.reasons.push(`Line ${line}: \`break\` / \`return\` can stop this loop early → the count below is an upper bound`);
  }
  if (dataStop) {
    ctx.upper = true;
    ctx.reasons.push(`Line ${line}: the condition also tests the array's values, which can stop this loop early → the count below is an upper bound (worst case)`);
  }

  // 4. the body, with the loop variable as a symbol
  const frame: LoopFrame = {
    v, kind: update.kind, top: chosen.top, topText: chosen.topText, fromConst: chosen.fromConst, count: chosen.count, line, node: s, amortized: [], envAtEntry: new Map(ctx.env), start,
  };
  const envBefore = new Map(ctx.env);
  const writtenInBody = writes(s.body, null);
  for (const w of writtenInBody) if (w !== v) ctx.env.set(w, null);
  ctx.env.set(v, variable(v));
  ctx.loops.push(frame);
  const body = stmtCost(s.body, ctx);
  ctx.loops.pop();
  for (const w of writtenInBody) ctx.env.set(w, null);
  ctx.env.set(v, null);

  if (amortize && outer) {
    // the whole run of this loop, over every round of the outer loop: its range, once
    let total = chosen.count;
    for (const l of ctx.loops) total = substitute(total, l.v, l.top);
    let each = add(ONE, body);
    for (const l of ctx.loops) each = substitute(each, l.v, l.top);
    outer.amortized.push(mul(total, each));
    const fixed = cxEqual(total, ONE) && bounds[0] ? exactRounds(start, bounds[0], update) : null;
    ctx.reasons.push(
      `Line ${line}: \`${v}\` is never reset by the loop on line ${outer.line} → over the whole run its loop runs ${fixed !== null ? `only ${fixed} times` : `at most about ${formatCx(total).slice(2, -1)} times`} IN TOTAL (sum, not product)`,
    );
    return ONE; // per outer round: one check of the condition
  }

  const perRound = add(ONE, body);
  const total = add(sumOver(perRound, frame), ...frame.amortized);
  countersAfter(s, chosen.count, ctx, envBefore);
  const tail = mentions(body, v)
    ? `; ${sumText(body, frame, total)}`
    : !cxEqual(perRound, ONE)
      ? `, each round about ${formatCx(perRound).slice(2, -1)} → ${formatCx(total)}`
      : '';
  ctx.reasons.push(`Line ${line}: ${chosen.reason}${tail}`);
  return total;
}

/** "about N rounds", or "exactly 100 rounds (a fixed number)" for loops with constant ends. */
function roundsText(count: Cx, exact: number | null): string {
  if (cxEqual(count, ONE)) return exact !== null ? `exactly ${exact} round${exact === 1 ? '' : 's'} (a fixed number, whatever N is)` : 'a fixed number of rounds';
  return `about ${formatCx(count).slice(2, -1)} rounds`;
}

/** Runs a loop with constant ends to count its rounds exactly (for the explanation only). */
function exactRounds(start: Poly, b: Bound, update: Update): number | null {
  if (!isConstant(start) || !isConstant(b.bound) || !isConstant(update.step)) return null;
  let i = constValue(start);
  const B = constValue(b.bound);
  const step = constValue(update.step);
  const holds = (x: number) => {
    const y = x ** b.root;
    return b.op === '<' ? y < B : b.op === '<=' ? y <= B : b.op === '>' ? y > B : y >= B;
  };
  let n = 0;
  while (holds(i) && n <= 1_000_000) {
    n++;
    i = update.kind === 'add' ? i + step : update.kind === 'mul' ? i * step : Math.trunc(i / step);
  }
  return n > 1_000_000 ? null : n;
}

/** The sum behind a nested loop, in the course's words. */
function sumText(body: Cx, f: LoopFrame, total: Cx): string {
  const m = simplify(body).find((x) => (x.pow[f.v] ?? 0) !== 0 || (x.log[f.v] ?? 0) !== 0);
  const top = /^[\w√]+$/.test(f.topText) ? f.topText : `(${f.topText})`;
  const result = formatCx(total);
  if (!m) return `→ ${result}`;
  const p = m.pow[f.v] ?? 0;
  const q = m.log[f.v] ?? 0;
  if (f.kind !== 'add') {
    if (p === 1 && q === 0) return `the inner loop runs about ${f.v} times → 1 + 2 + 4 + … + ${top} ≈ 2·${top} (a geometric sum) → ${result}`;
    return `the inner work depends on ${f.v} → summed over the doubling values of ${f.v} → ${result}`;
  }
  const v = f.v;
  if (q === 0 && p === 1) return `the inner loop runs about ${v} times → 1 + 2 + … + ${top} = ${top}(${top}+1)/2 → ${result}`;
  if (q === 0 && p === 2) return `the inner loop runs about ${v}² times → 1² + 2² + … + ${top}² ≈ ${top}³/3 → ${result}`;
  if (q === 0 && p === -1) return `the inner loop runs about ${formatCx([m]).slice(2, -1)} times → ${top}/1 + ${top}/2 + … + ${top}/${top} ≈ ${top}·ln ${top} (harmonic sum) → ${result}`;
  if (q === 1 && p === 0) return `the inner loop runs about log ${v} times → log 1 + log 2 + … + log ${top} ≈ ${top} log ${top} → ${result}`;
  return `the inner work is about ${formatCx([m]).slice(2, -1)} → summed over every ${v} → ${result}`;
}

const SUB: Record<string, string> = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉' };
const subscript = (n: number) => String(n).split('').map((c) => SUB[c] ?? c).join('');

// ---------- recursion ----------

/** Does a statement always end the function (return on every path)? */
function alwaysReturns(s: Stmt): boolean {
  if (s.kind === 'return') return true;
  if (s.kind === 'block') return s.body.some(alwaysReturns);
  if (s.kind === 'if') return s.else !== null && alwaysReturns(s.then) && alwaysReturns(s.else);
  return false;
}

/**
 * Self-calls on the most expensive path. A sequence adds up, `if / else` takes the bigger branch,
 * and a branch that returns ends the path: `if (…) return bs(…); return bs(…);` makes ONE call.
 */
function worstSelfCalls(s: Stmt, name: string): number {
  const inExpr = (e: Expr) => [...exprs(e)].filter((x) => x.kind === 'call' && x.name === name).length;
  const seq = (list: readonly Stmt[]): number => {
    if (list.length === 0) return 0;
    const [first, ...rest] = list as [Stmt, ...Stmt[]];
    if (first.kind === 'return') return first.value ? inExpr(first.value) : 0;
    if (first.kind === 'if') {
      const cond = inExpr(first.cond);
      const branch = (b: Stmt | null) => (b === null ? seq(rest) : alwaysReturns(b) ? worstSelfCalls(b, name) : worstSelfCalls(b, name) + seq(rest));
      return cond + Math.max(branch(first.then), branch(first.else));
    }
    if (first.kind === 'block') return alwaysReturns(first) ? worstSelfCalls(first, name) : worstSelfCalls(first, name) + seq(rest);
    return worstSelfCalls(first, name) + seq(rest);
  };
  switch (s.kind) {
    case 'block':
      return seq(s.body);
    case 'if':
      return inExpr(s.cond) + Math.max(worstSelfCalls(s.then, name), s.else ? worstSelfCalls(s.else, name) : 0);
    default:
      return stmtExprs(s).reduce((sum, e) => sum + inExpr(e), 0);
  }
}

/**
 * Self-calls on the CHEAPEST path. 0 means some way through the function makes no recursive call:
 * a base case, written (`if (n == 0) return;`) or implicit (`if (low < high) { …calls… }`: when the
 * guard is false nothing happens).
 */
function fewestSelfCalls(s: Stmt, name: string): number {
  const inExpr = (e: Expr) => [...exprs(e)].filter((x) => x.kind === 'call' && x.name === name).length;
  const seq = (list: readonly Stmt[]): number => {
    if (list.length === 0) return 0;
    const [first, ...rest] = list as [Stmt, ...Stmt[]];
    if (first.kind === 'return') return first.value ? inExpr(first.value) : 0;
    if (first.kind === 'if') {
      const cond = inExpr(first.cond);
      const branch = (b: Stmt | null) => (b === null ? seq(rest) : alwaysReturns(b) ? fewestSelfCalls(b, name) : fewestSelfCalls(b, name) + seq(rest));
      return cond + Math.min(branch(first.then), branch(first.else));
    }
    if (first.kind === 'for' || first.kind === 'while') return seq(rest) + stmtExprs(first).reduce((sum, e) => sum + inExpr(e), 0); // the body may not run
    if (first.kind === 'block') return alwaysReturns(first) ? fewestSelfCalls(first, name) : fewestSelfCalls(first, name) + seq(rest);
    return fewestSelfCalls(first, name) + seq(rest);
  };
  switch (s.kind) {
    case 'block':
      return seq(s.body);
    case 'if':
      return inExpr(s.cond) + Math.min(fewestSelfCalls(s.then, name), s.else ? fewestSelfCalls(s.else, name) : 0);
    default:
      return stmtExprs(s).reduce((sum, e) => sum + inExpr(e), 0);
  }
}

function hasBaseCase(fn: FunctionDecl): boolean {
  return fewestSelfCalls(fn.body, fn.name) === 0;
}

function recursion(program: Program, fn: FunctionDecl, callStack: string[], reasons: string[]): { time: Cx; depth: Cx; worst?: Worst | null } {
  const cached = recursionCache.get(fn);
  if (cached) {
    if ('error' in cached) throw new GiveUp(cached.error);
    reasons.push(...cached.reasons);
    return cached;
  }
  const mine: string[] = [];
  try {
    const r = solveRecursion(program, fn, callStack, mine);
    recursionCache.set(fn, { ...r, reasons: mine });
    reasons.push(...mine);
    return r;
  } catch (e) {
    if (e instanceof GiveUp) recursionCache.set(fn, { error: e.message });
    throw e;
  }
}

function solveRecursion(program: Program, fn: FunctionDecl, callStack: string[], reasons: string[]): { time: Cx; depth: Cx; worst?: Worst | null } {
  const line = fn.line;
  for (const s of stmts(fn.body)) {
    if ((s.kind === 'for' || s.kind === 'while' || s.kind === 'dowhile') && allExprs(s.body).concat(stmtExprs(s)).some((e) => e.kind === 'call' && e.name === fn.name)) {
      giveUp(s.line, `\`${fn.name}\` calls itself inside a loop: not analysable statically`);
    }
  }
  if (!hasBaseCase(fn)) giveUp(line, `\`${fn.name}\` has no base case that stops the recursion`);
  const calls = allExprs(fn.body).filter((e): e is Expr & { kind: 'call' } => e.kind === 'call' && e.name === fn.name);
  const roles = sizeRoles(fn);
  const exprText = (e: Expr) => program.source.slice(e.start, e.end).replace(/\s+/g, '');
  // which parameter shrinks, and how
  let sizeIndex = -1;
  let mode: 'dec' | 'div' | null = null;
  let amount = Infinity; // dec: smallest decrement; div: the divisor
  const shapes: string[] = [];
  let letter = '';
  /** Quick sort's split point (a local that can be anywhere in the range), if any. */
  let split: string | null = null;
  // Euclid as recursion: gcd(b, a % b) → about log b calls (worst case: consecutive Fibonacci numbers)
  if (calls.length === 1 && fn.params.length >= 2) {
    const c = calls[0] as Expr & { kind: 'call' };
    const [p0, p1] = fn.params as [Param, Param];
    const [x0, x1] = c.args;
    if (x0?.kind === 'var' && x0.name === p1.name && x1?.kind === 'binary' && x1.op === '%' && x1.left.kind === 'var' && x1.left.name === p0.name && x1.right.kind === 'var' && x1.right.name === p1.name) {
      const l = roles.letters.get(p1.name) ?? 'N';
      reasons.push(`Line ${line}: \`${fn.name}\` calls itself with (${p1.name}, ${p0.name} % ${p1.name}) (Euclid): the remainders at least halve every two calls → about log ${l} calls; the stack is that deep`);
      return { time: logOf(l), depth: logOf(l), worst: { input: 'two consecutive Fibonacci numbers, like gcd(89, 55)', average: null } };
    }
  }
  const range = roles.range;
  const rangeChanges = range !== null && calls.some((c) => fn.params.some((p, k) => (p.name === range.lo || p.name === range.hi) && !(c.args[k]?.kind === 'var' && (c.args[k] as Expr & { kind: 'var' }).name === p.name)));
  if (range && rangeChanges) {
    // a range (lo, hi): its size is hi − lo; with lo = 0 and hi = N, follow the locals (mid) into each call
    letter = roles.letters.get(range.hi) as string;
    const env = paramEnv(fn, roles);
    const lookup = (n: string) => (env.has(n) ? (env.get(n) ?? null) : null);
    // locals in code order, also inside a guard (`if (low < high) { int mid = …; … }`)
    for (const s of stmts(fn.body)) {
      if (s.kind === 'decl') for (const d of s.decls) env.set(d.name, d.init ? polyOf(d.init, lookup) : null);
      if (s.kind === 'expr' && s.expr.kind === 'assign' && s.expr.op === '=' && s.expr.target.kind === 'var') env.set(s.expr.target.name, polyOf(s.expr.value, lookup));
    }
    const loK = fn.params.findIndex((p) => p.name === range.lo);
    const hiK = fn.params.findIndex((p) => p.name === range.hi);
    sizeIndex = hiK;
    for (const call of calls) {
      const lo = call.args[loK] ? polyOf(call.args[loK] as Expr, lookup) : null;
      const hi = call.args[hiK] ? polyOf(call.args[hiK] as Expr, lookup) : null;
      // a split point that can be anywhere in the range (quick sort: p = partition(a, lo, hi);
      // calls on lo … p − 1 and p + 1 … hi): the worst split is at one end every time
      const splitAt = (e: Expr | undefined) => {
        const base = e?.kind === 'binary' && (e.op === '+' || e.op === '-') && e.right.kind === 'num' ? e.left : e;
        return base?.kind === 'var' && !fn.params.some((q) => q.name === base.name) && lookup(base.name) === null ? base.name : null;
      };
      const splitVar = (!lo && hi && splitAt(call.args[loK])) || (!hi && lo && splitAt(call.args[hiK])) || null;
      if (splitVar) {
        split = splitVar;
        mode = 'dec';
        amount = 1;
        shapes.push(`the part ${!lo ? 'after' : 'before'} ${splitVar}`);
        continue;
      }
      if (!lo || !hi) giveUp(call.line, `can't tell how the range ${range.lo}…${range.hi} changes in the call \`${fn.name}(…)\``);
      const size = minus(hi as Poly, lo as Poly);
      // the leading term against N: N/2 − 1 → half, N − 1 → one less
      const lead = normalize(size).find((x) => (x.pow[letter] ?? 0) === 1 && Object.keys(x.pow).length === 1);
      const rest = minus(size, lead ? [lead] : []);
      if (!lead || !isConstant(rest)) giveUp(call.line, `the call \`${fn.name}(…)\` doesn't make the range smaller in a simple way`);
      const c = (lead as Poly[number]).c;
      if (Math.abs(c - 1) < 1e-9 && constValue(rest) < 0) {
        if (mode === 'div' && !split) giveUp(call.line, 'the calls shrink the range in different ways');
        mode = 'dec';
        amount = Math.min(amount, -constValue(rest));
        shapes.push(`a range ${-constValue(rest)} smaller`);
      } else if (c > 0 && c < 1) {
        const b = Math.round(1 / c);
        if (mode === 'dec') giveUp(call.line, 'the calls shrink the range in different ways');
        if (mode === 'div' && Math.abs(b - amount) > 1e-9) giveUp(call.line, 'the calls divide the range by different numbers');
        mode = 'div';
        amount = b;
        shapes.push(`half the range (${call.args[loK] ? exprText(call.args[loK] as Expr) : range.lo}…${call.args[hiK] ? exprText(call.args[hiK] as Expr) : range.hi})`);
      } else giveUp(call.line, `the call \`${fn.name}(…)\` doesn't make the range smaller`);
    }
  } else {
    // an index that walks up to a container's size: f(v, i + 1) with `if (i == v.size()) return …`
    const env0 = paramEnv(fn, roles);
    const look0 = (n: string) => (env0.has(n) ? (env0.get(n) ?? null) : null);
    const walkTo = (p: Param): Poly | null => {
      for (const e of allExprs(fn.body)) {
        if (e.kind !== 'binary' || !['==', '>=', '>'].includes(e.op) || e.left.kind !== 'var' || e.left.name !== p.name) continue;
        const b = polyOf(e.right, look0);
        if (b && !isConstant(b)) return b;
      }
      return null;
    };
    for (const call of calls) {
      fn.params.forEach((p, k) => {
        const arg = call.args[k];
        if (!arg) return;
        if (arg.kind === 'var' && arg.name === p.name) return;
        if (p.dims) return;
        if (!roles.letters.has(p.name) && arg.kind === 'binary' && arg.op === '+' && arg.left.kind === 'var' && arg.left.name === p.name && arg.right.kind === 'num' && arg.right.value > 0) {
          const top = walkTo(p);
          const m = top ? magnitude(top) : null;
          const only = m && m.length === 1 ? vars(m[0] as Mono) : [];
          if (m && only.length === 1 && cxEqual(m, power(only[0] as string))) {
            if (sizeIndex !== -1 && sizeIndex !== k) giveUp(call.line, 'more than one parameter changes in the recursive calls');
            sizeIndex = k;
            letter = only[0] as string;
            if (mode === 'div') giveUp(call.line, 'the calls shrink the input in different ways');
            mode = 'dec';
            amount = Math.min(amount, arg.right.value);
            shapes.push(`${p.name} + ${arg.right.value} (${p.name} walks up to ${formatPoly(top as Poly)}: ${letter} − ${p.name} left)`);
            return;
          }
        }
        const l = roles.letters.get(p.name) ?? p.name;
        const poly = polyOf(arg, (n) => (n === p.name ? variable(l) : null));
        if (!poly) giveUp(call.line, `can't tell how \`${p.name}\` changes in the call \`${fn.name}(…)\``);
        if (sizeIndex !== -1 && sizeIndex !== k) giveUp(call.line, 'more than one parameter changes in the recursive calls');
        sizeIndex = k;
        letter = l;
        const diff = minus(poly as Poly, variable(l));
        const ratio = divide(poly as Poly, variable(l));
        if (isConstant(diff) && constValue(diff) < 0) {
          if (mode === 'div') giveUp(call.line, 'the calls shrink the input in different ways');
          mode = 'dec';
          amount = Math.min(amount, -constValue(diff));
          shapes.push(`${l} − ${-constValue(diff)}`);
        } else if (ratio && isConstant(ratio) && constValue(ratio) > 0 && constValue(ratio) < 1) {
          if (mode === 'dec') giveUp(call.line, 'the calls shrink the input in different ways');
          const b = 1 / constValue(ratio);
          if (mode === 'div' && Math.abs(b - amount) > 1e-9) giveUp(call.line, 'the calls divide the input by different numbers');
          mode = 'div';
          amount = b;
          shapes.push(`${l}/${b}`);
        } else giveUp(call.line, `the call \`${fn.name}(…)\` doesn't make the input smaller in a simple way`);
      });
    }
  }
  if (sizeIndex === -1 || !mode) return giveUp(line, `the calls to \`${fn.name}\` don't make the input smaller`);
  const a = worstSelfCalls(fn.body, fn.name);
  // f(n): the work of one call without its recursive calls
  const ctx = newCtx(program, fn, callStack, reasons, fn.name);
  const f0 = add(ONE, runBody(fn.body, ctx));
  lastContainers.set(fn, { sizes: new Map([...ctx.kinds.keys()].map((k) => [k, containerSize(k, ctx)])), cols: new Map(ctx.cols), sorts: [...ctx.sorts] });
  // hash operations inside a recursive function: their average cost
  const f = [...new Set(f0.flatMap((m) => vars(m)).filter((v) => v.startsWith(HASH)))].reduce((c, v) => substitute(c, v, ONE), f0);
  if (ctx.upper) giveUp(line, 'a loop inside the recursive function can stop early');
  for (const m of f) for (const v of vars(m)) if (v !== letter) giveUp(line, `the work of one call depends on \`${v}\``);
  const fText = formatCx(f).slice(2, -1);
  const call = [...new Set(shapes)].join(', ');
  let time: Cx;
  let depth: Cx;
  if (split) {
    // the worst split leaves one side empty every time: T(N) = T(N − 1) + f(N); a balanced split
    // (the average) gives T(N) = a·T(N/2) + f(N)
    depth = power(letter);
    time = mul(power(letter), f);
    const average = master(a, 2, f, letter);
    reasons.push(
      `Line ${line}: \`${fn.name}\` splits the range at \`${split}\`, which can be anywhere in it. Worst case (the split always at one end, e.g. already sorted input with the last element as pivot): T(${letter}) = T(${letter} − 1) + ${fText} → ${formatCx(time)}, and the stack is ${letter} calls deep. A balanced split: T(${letter}) = ${a}T(${letter}/2) + ${fText} → ${formatCx(average)} (the average)`,
    );
    return { time, depth, worst: { input: 'already sorted input: the split is always at one end', average: formatCx(average) } };
  }
  if (mode === 'dec') {
    depth = power(letter);
    if (a === 1) {
      time = mul(power(letter), f);
      reasons.push(`Line ${line}: \`${fn.name}\` calls itself once with ${call} → T(${letter}) = T(${letter} − ${amount}) + ${fText} → ${formatCx(time)}; the stack grows ${letter} calls deep`);
    } else {
      if (amount !== 1) giveUp(line, `${a} calls with ${letter} − ${amount}: not analysable statically`);
      time = expOf(letter, a);
      reasons.push(`Line ${line}: \`${fn.name}\` calls itself ${a} times (${call}) → T(${letter}) = ${a}·T(${letter} − 1) + ${fText} → ${formatCx(time)}; the stack is at most ${letter} calls deep`);
    }
  } else {
    depth = logOf(letter);
    const b = amount;
    time = master(a, b, f, letter);
    reasons.push(`Line ${line}: \`${fn.name}\` calls itself ${a === 1 ? 'once' : `${a} times`} with ${call} → T(${letter}) = ${a === 1 ? '' : a}T(${letter}/${b}) + ${fText} → ${formatCx(time)} (Master theorem); the stack is log${subscript(b)}${letter} + 1 calls deep`);
    const tree = recursionTree(a, b, f, letter, time);
    if (tree) reasons.push(`Line ${line}: ${tree}`);
  }
  return { time, depth };
}

/**
 * The recursion-tree working behind the Master theorem, in words (for "How we know"): level k has
 * a^k calls on N/b^k, each doing f(N/b^k); compare the levels' work. null when f has a log factor.
 */
export function recursionTree(a: number, b: number, f: Cx, letter: string, time: Cx): string | null {
  const fm = simplify(f)[0];
  if (!fm || simplify(f).length !== 1 || Object.keys(fm.log).length || Object.keys(fm.exp).length || fm.fact.length) return null;
  const d = fm.pow[letter] ?? 0;
  const p = Math.log(a) / Math.log(b);
  const sub = subscript(b);
  const N = letter;
  const calls = a === 1 ? '1 call' : `${a}^k calls`;
  const size = `${N}/${b}^k`;
  const each = d === 0 ? 'constant work' : `about ${d === 1 ? size : `(${size})^${d}`} work`;
  const levels = `log${sub}${N} + 1 levels`;
  const per = d === 0 ? (a === 1 ? 'constant' : `${a}^k`) : a === b ** d ? (d === 1 ? N : `${N}^${d}`) : `(${a}/${b ** d})^k · ${d === 1 ? N : `${N}^${d}`}`;
  const head = `Recursion tree: level k has ${calls} on ${size} elements, each doing ${each} → ${per} per level; there are ${levels}`;
  if (Math.abs(d - p) < 1e-9) return `${head}, all doing the same → ${per === 'constant' ? `(${levels.replace(' levels', '')})` : `${per} × (log${sub}${N} + 1)`} → ${formatCx(time)}`;
  if (d < p) return `${head}; the work grows towards the bottom, where the ${a}^(log${sub}${N}) = ${N}${p === 1 ? '' : `^${Math.round(p)}`} leaves dominate → ${formatCx(time)}`;
  return `${head}; the work shrinks level by level, so the top call's ${formatCx(f).slice(2, -1)} dominates → ${formatCx(time)}`;
}

/** The Master theorem: T(N) = a·T(N/b) + f(N). */
function master(a: number, b: number, f: Cx, letter: string): Cx {
  const p = Math.log(a) / Math.log(b); // compare f with N^(log_b a)
  const pRound = Math.round(p);
  if (Math.abs(p - pRound) > 1e-9) throw new GiveUp(`T(${letter}) = ${a}T(${letter}/${b}) + …: the exponent log${subscript(b)}${a} is not a whole number`);
  const fm = simplify(f)[0] as (typeof f)[number];
  const d = fm.pow[letter] ?? 0;
  const k = fm.log[letter] ?? 0;
  const critical = pRound === 0 ? ONE : power(letter, pRound);
  if (pRound === 0 && d < 1e-9) return logOf(letter, k + 1);
  if (d < pRound - 1e-9) return critical;
  if (Math.abs(d - pRound) < 1e-9) return mul(critical, logOf(letter, k + 1));
  return f;
}

// ---------- space ----------

/** Bytes of the variables alive at the busiest moment of a statement (like the interpreter), as a
 * polynomial in the size letters (arrays: count × size, `int arr[N]` → 4N B). */
type SizeOf = (e: Expr, line: number) => Poly;

/** One variable in the space breakdown (Class 6): input (parameters), output (returned) or auxiliary. */
export interface SpaceItem {
  name: string;
  /** "4 B", "4N B" */
  bytes: string;
  kind: 'input' | 'output' | 'aux';
}

/** Space like the notes: auxiliary (the main answer) and total = input + output + auxiliary. */
export interface SpaceBreakdown {
  items: SpaceItem[];
  aux: Poly;
  auxText: string;
  total: Poly | null;
  totalText: string | null;
  totalCx: Cx | null;
}

/** The containers of the function whose space is being added up (their sizes from the time analysis). */
let SPACE_CONTAINERS: { sizes: Map<string, Cx | null>; cols: Map<string, Cx | null> } | null = null;

/** A container's elements × the element's bytes (docs/STL_V4.md "Space": int 4 B, pair<int, int> 8 B). */
function containerBytes(name: string, t: StlType, line: number): Poly {
  const size = SPACE_CONTAINERS?.sizes.get(name);
  if (!size) return giveUp(line, `can't tell how big \`${name}\` gets`);
  let count = polyFromCx(size);
  const inner = t.k === 'vector' && isStl(t.of) && t.of.k === 'vector' ? t.of : null;
  if (inner) {
    const cols = SPACE_CONTAINERS?.cols.get(name);
    const cp = cols ? polyFromCx(cols) : null;
    if (!cp) return giveUp(line, `can't tell how long the rows of \`${name}\` are`);
    count = count && times(count, cp);
  }
  if (!count) return giveUp(line, `can't tell how big \`${name}\` gets`);
  return scale(count, entryBytes(inner ?? t));
}

function declBytes(type: Stmt & { kind: 'decl' }, d: Declarator, items: SpaceItem[], sizeOf: SizeOf, outputs: Set<string>): Poly {
  if (type.stl || type.auto) {
    const t = type.stl ?? null;
    const known = SPACE_CONTAINERS?.sizes.has(d.name);
    if (t?.k === 'class') return [];
    if ((t && t.k !== 'pair') || known) {
      const kind = outputs.has(d.name) ? 'output' : 'aux';
      const bytes = containerBytes(d.name, (t ?? { k: 'vector', of: 'int' }) as StlType, d.line);
      items.push({ name: d.name, bytes: bytesText(bytes), kind });
      return kind === 'output' ? [] : bytes;
    }
    // a pair, an iterator, an auto number: a few bytes
    const each = t?.k === 'pair' ? entryBytes({ k: 'vector', of: t }) : 8;
    items.push({ name: d.name, bytes: `${each} B`, kind: outputs.has(d.name) ? 'output' : 'aux' });
    return outputs.has(d.name) ? [] : constant(each);
  }
  const each = BYTES[type.type];
  if (!d.dims) {
    // the returned variable is OUTPUT space, not auxiliary (Class 6, page 6)
    const kind = outputs.has(d.name) ? 'output' : 'aux';
    items.push({ name: d.name, bytes: `${each} B`, kind });
    return kind === 'output' ? [] : constant(each);
  }
  let count: Poly = constant(1);
  d.dims.forEach((x) => {
    count = times(count, x ? sizeOf(x, d.line) : constant(d.list?.length ?? 0));
  });
  const bytes = scale(count, each);
  items.push({ name: d.name, bytes: bytesText(bytes), kind: 'aux' });
  return bytes;
}

/** The bigger of two byte counts (when they can't be compared: their sum, the same Big-O). */
function maxPoly(a: Poly, b: Poly): Poly {
  const d = normalize(minus(a, b));
  if (d.every((t) => t.c >= 0)) return a;
  if (d.every((t) => t.c <= 0)) return b;
  return plus(a, b);
}

function peakBytes(s: Stmt, items: SpaceItem[], sizeOf: SizeOf, outputs: Set<string>): Poly {
  switch (s.kind) {
    case 'block': {
      let own: Poly = [];
      for (const x of s.body) if (x.kind === 'decl') for (const d of x.decls) own = plus(own, declBytes(x, d, items, sizeOf, outputs));
      const inner = s.body.filter((x) => x.kind !== 'decl').map((x) => peakBytes(x, items, sizeOf, outputs));
      return plus(own, inner.reduce(maxPoly, [] as Poly));
    }
    case 'for': {
      let init: Poly = [];
      if (s.init?.kind === 'decl') for (const d of s.init.decls) init = plus(init, declBytes(s.init, d, items, sizeOf, outputs));
      return plus(init, peakBytes(s.body, items, sizeOf, outputs));
    }
    case 'while':
    case 'dowhile':
      return peakBytes(s.body, items, sizeOf, outputs);
    case 'foreach': {
      // the loop variable (a reference to a container's element costs nothing extra worth counting)
      const own = s.stl || s.ref ? 0 : s.auto ? 8 : BYTES[s.type];
      if (own) items.push({ name: s.name, bytes: `${own} B`, kind: 'aux' });
      return plus(constant(own), peakBytes(s.body, items, sizeOf, outputs));
    }
    case 'if':
      return maxPoly(peakBytes(s.then, items, sizeOf, outputs), s.else ? peakBytes(s.else, items, sizeOf, outputs) : []);
    case 'decl': {
      let all: Poly = [];
      for (const d of s.decls) all = plus(all, declBytes(s, d, items, sizeOf, outputs));
      return all;
    }
    default:
      return [];
  }
}

const degree = (t: Poly[number]) => Object.values(t.pow).reduce((a, b) => a + b, 0);

/** "8N² + 4N + 16 B" (highest order term first). */
export function bytesText(p: Poly): string {
  const terms = [...normalize(p)].sort((a, b) => degree(b) - degree(a));
  if (terms.length === 0) return '0 B';
  return `${terms.map((t) => formatPoly([t])).join(' + ').replace(/\+ −/g, '− ').replace(/\+ -/g, '− ')} B`;
}

/** The function's output: variables named in its LAST return (an early `return mid` inside a loop
 * doesn't make mid the output; Class 6, page 6). */
function returnedNames(fn: FunctionDecl): Set<string> {
  const params = new Set(fn.params.map((p) => p.name));
  const out = new Set<string>();
  const last = [...fn.body.body].reverse().find((s): s is Stmt & { kind: 'return' } => s.kind === 'return');
  if (!last?.value) return out;
  // `return vector<int>(s.begin(), s.end())`: a new container is the output, not s
  if (last.value.kind === 'construct' || last.value.kind === 'method') return out;
  for (const x of exprs(last.value)) if (x.kind === 'var' && !params.has(x.name)) out.add(x.name);
  return out;
}

/** An array parameter whose first use (in code order) is a write: the caller's output (pf, out). */
function outputArrays(fn: FunctionDecl): Set<string> {
  const out = new Set<string>();
  for (const p of fn.params.filter((q) => q.dims)) {
    const uses: { at: number; write: boolean }[] = [];
    for (const e of allExprs(fn.body)) {
      if (e.kind === 'index') {
        const base = e.array.kind === 'index' ? e.array.array : e.array;
        if (base.kind === 'var' && base.name === p.name) uses.push({ at: e.start, write: false });
      }
      if (e.kind === 'assign' && e.target.kind === 'index') {
        const base = e.target.array.kind === 'index' ? e.target.array.array : e.target.array;
        if (base.kind === 'var' && base.name === p.name) uses.push({ at: e.target.start, write: e.op === '=' });
      }
    }
    // a write is recorded twice (as an index and as the assignment's target): the target wins
    uses.sort((a, b) => a.at - b.at || Number(b.write) - Number(a.write));
    if (uses[0]?.write) out.add(p.name);
  }
  return out;
}

const isRecursive = (fn: FunctionDecl) => allExprs(fn.body).some((e) => e.kind === 'call' && e.name === fn.name);

/** Locals of a function at its busiest moment, with the sizes the caller gives (or its own letters). */
function localsPeak(fn: FunctionDecl, env: Map<string, Poly | null>, items: SpaceItem[], outputs: Set<string>): Poly {
  const sizeOf: SizeOf = (e, line) => {
    const poly = polyOf(e, (n) => (env.has(n) ? (env.get(n) ?? null) : null));
    if (!poly) giveUp(line, `can't tell the size of an array (\`${e.kind === 'var' ? e.name : 'its size'}\`)`);
    return poly as Poly;
  };
  return peakBytes(fn.body, items, sizeOf, outputs);
}

/** The biggest frame of a helper the function calls (its parameters + locals), with the caller's values. */
function calleePeak(program: Program, fn: FunctionDecl, env: Map<string, Poly | null>, items: SpaceItem[], seen: string[] = []): Poly {
  let peak: Poly = [];
  const lookup = (n: string) => (env.has(n) ? (env.get(n) ?? null) : null);
  for (const call of allExprs(fn.body).filter((e): e is Expr & { kind: 'call' } => e.kind === 'call' && e.name !== fn.name)) {
    const callee = program.functions.find((f) => f.name === call.name);
    if (!callee || isRecursive(callee) || seen.includes(callee.name)) continue;
    const argPolys = call.args.map((a) => polyOf(a, lookup));
    const calleeEnv = paramEnv(callee, sizeRoles(callee), argPolys);
    const own: SpaceItem[] = [];
    const params = constant(callee.params.reduce((sum, p) => sum + (p.dims ? 8 : BYTES[p.type]), 0));
    // a helper with its own containers (merge's `vector<int> temp` filled by push_back): their sizes
    // with the caller's values, from the same reading the time uses (the rounds of the loops that add)
    const ownContainers = [...stmts(callee.body)].some((x) => x.kind === 'decl' && x.stl !== undefined && x.stl.k !== 'class');
    const outer = SPACE_CONTAINERS;
    if (ownContainers) {
      const argSizes = call.args.map((a) => (a.kind === 'var' && outer?.sizes.has(a.name) ? { size: outer.sizes.get(a.name) ?? null, cols: outer.cols.get(a.name) ?? null } : null));
      const sub = newCtx(program, callee, [fn.name], [], null, argPolys, [], argSizes);
      runBody(callee.body, sub);
      SPACE_CONTAINERS = { sizes: new Map([...sub.kinds.keys()].map((k) => [k, containerSize(k, sub)])), cols: new Map(sub.cols) };
    }
    let locals: Poly;
    try {
      locals = localsPeak(callee, calleeEnv, own, new Set());
    } finally {
      SPACE_CONTAINERS = outer;
    }
    const frame = plus(plus(params, locals), calleePeak(program, callee, calleeEnv, [], [...seen, fn.name]));
    if (!items.some((x) => x.name === `${callee.name}(…)`)) items.push({ name: `${callee.name}(…)`, bytes: bytesText(frame), kind: 'aux' });
    peak = maxPoly(peak, frame);
  }
  return peak;
}

function spaceOf(program: Program, fn: FunctionDecl): { cx: Cx | null; formula: string | null; why: string | null; breakdown: SpaceBreakdown | null } {
  const items: SpaceItem[] = [];
  const roles = sizeRoles(fn);
  const env = paramEnv(fn, roles);
  const recursive = isRecursive(fn);
  // recursion: every call's frame holds all its locals (the returned one too)
  const outputs = recursive ? new Set<string>() : returnedNames(fn);
  const outArrays = outputArrays(fn);
  let localsPoly: Poly;
  let helpers: Poly;
  const helperItems: SpaceItem[] = [];
  const known = lastContainers.get(fn) ?? null;
  SPACE_CONTAINERS = known;
  // containers passed by value: a copy for this call (auxiliary), kept in every frame of a recursion
  const copies: Poly[] = [];
  const copyItems: SpaceItem[] = [];
  try {
    for (const p of fn.params) {
      if (!p.stl || p.ref || p.stl.k === 'class') continue;
      const bytes = containerBytes(p.name, p.stl, fn.line);
      copies.push(bytes);
      copyItems.push({ name: `${p.name} (a copy: passed by value)`, bytes: bytesText(bytes), kind: 'aux' });
    }
    localsPoly = localsPeak(fn, env, items, outputs);
    // the helpers see the function's top-level locals too (mergeSort passes m = (l + r) / 2 to merge)
    const withLocals = new Map(env);
    const look = (n: string) => (withLocals.has(n) ? (withLocals.get(n) ?? null) : null);
    for (const s of fn.body.body) if (s.kind === 'decl') for (const d of s.decls) if (!d.dims) withLocals.set(d.name, d.init ? polyOf(d.init, look) : null);
    helpers = calleePeak(program, fn, withLocals, helperItems);
  } catch (e) {
    if (e instanceof GiveUp) return { cx: null, formula: null, why: e.message, breakdown: null };
    throw e;
  }
  SPACE_CONTAINERS = null;
  const copyPoly = copies.reduce((a, b) => plus(a, b), [] as Poly);
  if (!recursive) localsPoly = plus(localsPoly, copyPoly);
  items.push(...copyItems);
  // sort's own stack: O(log N) (docs/STL_V4.md "Cost model additions")
  const sortStacks = (known?.sorts ?? []).map((n) => logCx(n));
  const arraysGrow = !isConstant(localsPoly);
  const locals = constValue(localsPoly);
  const auxItems = items.filter((x) => x.kind === 'aux');
  const uniqueAux = [...new Map(auxItems.map((x) => [`${x.name} ${x.bytes}`, x])).values()];
  const auxPoly = plus(localsPoly, helpers);
  const allAux = [...uniqueAux, ...helperItems];
  const listed = allAux.length
    ? `${allAux.map((x) => `${x.name} ${x.bytes}`).join(' + ')}${allAux.length > 1 || !isConstant(auxPoly) ? ` = ${bytesText(auxPoly)}` : ''}`
    : `0 B (no extra variables${outputs.size ? `; ${[...outputs].join(', ')} ${outputs.size > 1 ? 'are' : 'is'} the output` : ''})`;

  // total = input (parameters) + output + auxiliary (non-recursive code)
  const breakdown = (): SpaceBreakdown => {
    const inputItems: SpaceItem[] = [];
    const outputParamItems: SpaceItem[] = [];
    let input: Poly | null = [];
    let outputBytes: Poly = [];
    for (const p of fn.params) {
      if (p.stl && !p.dims) {
        // a map / set / pair parameter: its size is not a size of the analysis
        inputItems.push({ name: p.name, bytes: '?', kind: 'input' });
        input = null;
        continue;
      }
      if (!p.dims) {
        inputItems.push({ name: p.name, bytes: `${BYTES[p.type]} B`, kind: 'input' });
        input = input && plus(input, constant(BYTES[p.type]));
        continue;
      }
      const lengthParam = roles.arrayLength.get(p.name);
      const letter = lengthParam ? roles.letters.get(lengthParam) : undefined;
      if (!letter) {
        input = null;
        continue;
      }
      let count = variable(letter);
      const second = p.dims[1];
      const colsLetter = roles.letters.get(`${p.name}#cols`) ?? letter;
      if (p.dims.length === 2) count = times(count, second && second.kind === 'num' ? constant(second.value) : variable(colsLetter));
      const bytes = scale(count, p.stl ? entryBytes(p.stl.k === 'vector' && isStl(p.stl.of) && p.stl.of.k === 'vector' ? p.stl.of : p.stl) : BYTES[p.type]);
      if (outArrays.has(p.name)) {
        outputParamItems.push({ name: p.name, bytes: bytesText(bytes), kind: 'output' });
        outputBytes = plus(outputBytes, bytes);
      } else {
        inputItems.push({ name: p.name, bytes: bytesText(bytes), kind: 'input' });
        input = input && plus(input, bytes);
      }
    }
    const outputItems = items.filter((x) => x.kind === 'output');
    const output = plus(outputBytes, constant(outputItems.reduce((sum, x) => sum + Number.parseInt(x.bytes, 10), 0)));
    const total = input && !recursive ? plus(plus(input, output), auxPoly) : null;
    return {
      items: [...inputItems, ...outputParamItems, ...outputItems, ...allAux],
      aux: auxPoly,
      auxText: bytesText(auxPoly),
      total,
      totalText: total ? bytesText(total) : null,
      totalCx: total ? (magnitude(total) ?? ONE) : null,
    };
  };

  // calls to recursive helpers bring their stack
  const recursiveHelpers = allExprs(fn.body).filter((e): e is Expr & { kind: 'call' } => e.kind === 'call' && e.name !== fn.name);
  const helperStacks: Cx[] = [];
  for (const h of recursiveHelpers) {
    const callee = program.functions.find((f) => f.name === h.name);
    if (!callee || !isRecursive(callee)) continue;
    try {
      const r = recursion(program, callee, [fn.name], []);
      helperStacks.push(r.depth);
    } catch (e) {
      if (e instanceof GiveUp) return { cx: null, formula: null, why: e.message, breakdown: null };
      throw e;
    }
  }
  const helpersCx = magnitude(helpers) ?? ONE;
  if (!recursive) {
    const cx = add(arraysGrow ? (magnitude(localsPoly) ?? ONE) : ONE, isConstant(helpers) ? ONE : helpersCx, ...helperStacks, ...sortStacks);
    const sortText = sortStacks.length ? ` + sort's own stack ${sortStacks.map((c) => formatCx(c)).join(' + ')}` : '';
    return { cx, formula: `${listed}${sortText} → ${formatCx(cx)}`, why: null, breakdown: helperStacks.length ? null : breakdown() };
  }
  if (arraysGrow) return { cx: null, formula: null, why: `Line ${fn.line}: a recursive function that creates arrays: not analysable statically`, breakdown: null };
  if (copies.length) {
    // pass-by-value recursion: every frame on the stack keeps its own copy
    try {
      const { depth } = recursion(program, fn, [], []);
      const copyCx = magnitude(copyPoly) ?? ONE;
      const cx = mul(depth, copyCx);
      const depthText = formatCx(depth).slice(2, -1);
      return { cx, formula: `every call keeps its own copy of ${copyItems.map((x) => `${x.name.split(' ')[0]} (${x.bytes})`).join(' and ')} × ${depthText} calls on the stack → ${formatCx(cx)}. Pass it by reference (const vector<int>&) and the extra space is the stack only.`, why: null, breakdown: null };
    } catch (e) {
      if (e instanceof GiveUp) return { cx: null, formula: null, why: e.message, breakdown: null };
      throw e;
    }
  }
  try {
    const { depth } = recursion(program, fn, [], []);
    const frame = fn.params.reduce((sum, p) => sum + (p.dims ? 8 : BYTES[p.type]), 0) + locals;
    const depthText = formatCx(depth).slice(2, -1);
    // the stack, plus the biggest helper frame alive at the deepest call (merge's tmp array)
    const cx = isConstant(helpers) ? depth : add(depth, helpersCx);
    // one helper runs at a time: its biggest frame (merge with temp[100]: a constant 4xx B) is added once
    const helperText = helperItems.length ? ` + the biggest helper frame, alive once at a time (${helperItems.map((x) => `${x.name} ${x.bytes}`).join(', ')}${helperArrays(program, fn)})` : '';
    return {
      cx,
      formula: `${frame} B per call (${[...fn.params.map((p) => `${p.name} ${p.dims ? 8 : BYTES[p.type]} B`), ...uniqueAux.map((x) => `${x.name} ${x.bytes}`)].join(' + ')}) × ${depthText} calls on the stack = ${frame}·${depthText} B${helperText} → ${formatCx(cx)}`,
      why: null,
      breakdown: null,
    };
  } catch (e) {
    if (e instanceof GiveUp) return { cx: null, formula: null, why: e.message, breakdown: null };
    throw e;
  }
}

/** "; temp[100] = 400 B": the fixed-size arrays inside the helpers a function calls. */
function helperArrays(program: Program, fn: FunctionDecl): string {
  const out: string[] = [];
  for (const call of allExprs(fn.body).filter((e): e is Expr & { kind: 'call' } => e.kind === 'call' && e.name !== fn.name)) {
    const callee = program.functions.find((f) => f.name === call.name);
    if (!callee) continue;
    for (const s of stmts(callee.body)) {
      if (s.kind !== 'decl') continue;
      for (const d of s.decls) if (d.dims && d.dims.every((x) => x?.kind === 'num')) out.push(`${d.name}[${d.dims.map((x) => (x as Expr & { kind: 'num' }).value).join('][')}] = ${d.dims.reduce((p, x) => p * (x as Expr & { kind: 'num' }).value, BYTES[s.type])} B`);
    }
  }
  return out.length ? `: ${[...new Set(out)].join(', ')}` : '';
}
