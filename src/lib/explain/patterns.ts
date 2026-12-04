// "Explain my code", part 2: patterns (docs/EXPLAIN_MY_CODE.md "Patterns"). Each pattern is found
// from the syntax tree (int-overflow: from the run), links to the lesson steps that teach it, and
// some carry a warning about a real bug. Reported in the table's order, each at most once.

import type { Expr, FunctionDecl, Program, Stmt } from '../../playground/ast';
import type { TraceEvent } from '../../playground/interpreter';
import {
  rangeShapes,
  allExpressions,
  allStatements,
  declaredIn,
  expressionsIn,
  isNum,
  isVar,
  loopsIn,
  sameExpr,
  scalarParams,
  selfCalls,
  type LoopNode,
  type LoopShape,
} from './astTools';

export type PatternId =
  | 'counted-1-to-N'
  | 'counted-0-to-N'
  | 'constant-bound'
  | 'halving'
  | 'doubling'
  | 'sqrt-bound'
  | 'divisibility-check'
  | 'factor-pairs'
  | 'nested-square'
  | 'nested-triangle'
  | 'nested-down-to-i'
  | 'inner-not-reset'
  | 'nested-halving-outer'
  | 'array-index-scan'
  | 'early-return-search'
  | 'running-max'
  | 'recursion-linear'
  | 'infinite-multiply-zero'
  | 'caret-is-xor'
  | 'binary-search'
  | 'two-pointers-converge'
  | 'int-overflow'
  | 'hash-lookup'
  | 'frequency-map'
  | 'sort-then-scan'
  | 'sliding-window-map'
  | 'erase-front-in-loop'
  | 'insert-front-in-loop'
  | 'pass-by-value-copy'
  | 'size-minus-one-unsigned';

export interface PatternInfo {
  id: PatternId;
  /** Plain name on the "Learn this" card. */
  name: string;
  /** What it means, in plain words (app text, not the notes). */
  explain: string;
  /** Lesson steps that teach it ("class-03/it-3"). */
  links: string[];
  /** Practice `skills` tags that train it. */
  skills: string[];
}

/** The table, in report order. */
export const PATTERNS: readonly PatternInfo[] = [
  { id: 'counted-1-to-N', name: 'A loop from 1 to N', explain: 'The loop variable goes 1, 2, 3, … up to N, so the body runs exactly N times.', links: ['class-03/it-3'], skills: ['iterations', 'loops'] },
  { id: 'counted-0-to-N', name: 'A loop from 0 while i < N', explain: 'The loop variable goes 0, 1, 2, … up to N − 1: still N rounds.', links: ['class-03/it-4'], skills: ['iterations', 'loops'] },
  { id: 'constant-bound', name: 'A loop with a fixed number of rounds', explain: 'The number of rounds is written in the code, so it does not grow with the input: O(1), even if the number is large.', links: ['class-06/sum4', 'class-06/loop-1e5'], skills: ['constant'] },
  { id: 'halving', name: 'Halving loop', explain: 'The variable is divided each round, so it reaches the end after about log N rounds.', links: ['class-03/it-6', 'class-03/it-7'], skills: ['log'] },
  { id: 'doubling', name: 'Doubling loop', explain: 'The variable is multiplied each round, so it passes N after about log N rounds.', links: ['class-03/it-9', 'class-03/it-10'], skills: ['log', 'doubling'] },
  { id: 'sqrt-bound', name: 'Loop up to √N', explain: 'The condition i*i <= N stops the loop when i passes √N, so it runs about √N rounds.', links: ['class-01/opt-3', 'class-01/opt-8'], skills: ['sqrt'] },
  { id: 'divisibility-check', name: 'Divisibility check', explain: 'N % i == 0 asks "does i divide N exactly?" (the remainder is 0).', links: ['class-01/cf-1'], skills: ['factors'] },
  { id: 'factor-pairs', name: 'Factor pairs', explain: 'When i divides N, N/i divides it too: one check finds two factors.', links: ['class-01/opt-1', 'class-01/opt-7'], skills: ['factors'] },
  { id: 'nested-square', name: 'Nested loops, both up to N', explain: 'For each of the N outer rounds the inner loop runs N times: N × N rounds in total.', links: ['class-04/n3'], skills: ['nested-loops'] },
  { id: 'nested-triangle', name: 'Inner loop up to the outer variable', explain: 'The inner loop runs 1, 2, 3, … N times: 1 + 2 + … + N = N(N+1)/2 rounds in total.', links: ['class-04/n5', 'class-03/sum-2'], skills: ['nested-loops', 'sum-formula'] },
  { id: 'nested-down-to-i', name: 'Inner loop counting down to the outer variable', explain: 'The inner loop starts high and stops at the outer variable, so its rounds shrink as the outer loop goes on.', links: ['class-04/n6'], skills: ['nested-loops'] },
  { id: 'inner-not-reset', name: 'Inner variable never reset', explain: 'The inner loop\'s variable is created outside the outer loop, so after its first run it stays at the end: later rounds skip the inner loop.', links: ['class-04/n7', 'class-03/nest-5'], skills: ['nested-loops', 'trap'] },
  { id: 'nested-halving-outer', name: 'Halving outer loop, inner up to it', explain: 'The inner loop runs N, N/2, N/4, … times: about 2N rounds in total.', links: ['class-04/n8', 'class-04/n8-sum'], skills: ['nested-loops', 'geometric-sum'] },
  { id: 'array-index-scan', name: 'Walking through an array', explain: 'The loop variable is used as the index, so each round looks at the next element.', links: ['class-05/search'], skills: ['arrays'] },
  { id: 'early-return-search', name: 'Search that stops early', explain: 'The loop returns as soon as it finds a match.', links: ['class-05/search'], skills: ['arrays', 'worst-case'] },
  { id: 'running-max', name: 'Running maximum', explain: 'max keeps the largest value seen so far; each element is compared with it once.', links: ['class-06/sc-maxarr'], skills: ['arrays', 'space'] },
  { id: 'recursion-linear', name: 'Recursion that goes down by 1', explain: 'The function calls itself with N − 1 until the base case: N calls, one waiting on top of the other.', links: [], skills: [] },
  { id: 'infinite-multiply-zero', name: 'Multiplying a value that never changes', explain: 'Multiplying 0 (or squaring 1) gives the same value again, so the loop variable never moves.', links: ['class-03/it-8', 'class-03-5/q5'], skills: ['infinite-loop', 'trap'] },
  { id: 'caret-is-xor', name: '^ is not "to the power"', explain: 'In C++, ^ is XOR, a bit operation. It is not a power.', links: ['class-04/hw2', 'class-06/loop-1e5'], skills: ['trap'] },
  { id: 'binary-search', name: 'Binary search', explain: 'The range lo…hi halves each round (mid is its middle), so it takes about log₂N rounds.', links: [], skills: ['log'] },
  { id: 'two-pointers-converge', name: 'Two pointers moving towards each other', explain: 'One index starts at the beginning and one at the end; each round at least one moves inwards, so together they take at most N steps.', links: [], skills: [] },
  { id: 'int-overflow', name: 'int overflow', explain: 'An int holds values up to about 2 × 10⁹. A bigger result wraps around to a wrong (often negative) number.', links: ['class-06/con-q', 'class-06/con-code'], skills: ['data-types', 'constraints'] },
  // v4-stl (docs/STL_V4.md "Pictures"; lesson links come when those lessons exist)
  { id: 'hash-lookup', name: 'Hash lookup (seen set / need map)', explain: 'An unordered_set / unordered_map answers "have I seen this value?" in O(1) on average, so one pass over the data is enough.', links: [], skills: [] },
  { id: 'frequency-map', name: 'Frequency map', explain: 'm[x]++ counts how many times each value appears (a missing key starts at 0).', links: [], skills: [] },
  { id: 'sort-then-scan', name: 'Sort, then scan', explain: 'After sorting, equal or close values sit next to each other, so one pass finds them. The sort (O(N log N)) is the expensive part.', links: [], skills: [] },
  { id: 'sliding-window-map', name: 'Sliding window', explain: 'The element entering the window is added and the one leaving it (index i − k) is removed, so the container never holds more than the window.', links: [], skills: [] },
  { id: 'erase-front-in-loop', name: 'erase at the front, in a loop', explain: 'erase(begin()) moves every remaining element one place left: O(N) each time.', links: [], skills: [] },
  { id: 'insert-front-in-loop', name: 'insert at the front, in a loop', explain: 'insert(begin(), x) moves every element one place right: O(N) each time.', links: [], skills: [] },
  { id: 'pass-by-value-copy', name: 'A container passed by value', explain: 'Without &, the function gets its own copy of the whole container: O(N) time and memory for every call.', links: [], skills: [] },
  { id: 'size-minus-one-unsigned', name: 'size() is unsigned', explain: 'v.size() is unsigned in C++: on an empty vector, v.size() - 1 is a huge number, not -1.', links: [], skills: [] },
];

export const WARNINGS: Partial<Record<PatternId, string>> = {
  'factor-pairs': 'Perfect squares get counted twice (Class 1, N = 16): add the `i == N/i` case.',
  'early-return-search': 'Best case 1 round, worst case N: Big O takes the worst case.',
  'infinite-multiply-zero': 'This loop never ends: i stays the same.',
  'caret-is-xor': '`^` is XOR in C++, not power, and `<=` is checked before `^`: `i<=2^N` means `(i<=2)^N`. Use `pow(2, N)` or `1<<N`.',
  'binary-search': 'Needs a sorted array: on this input the values are not in order, so binary search can miss the key.',
  'int-overflow': "The value went past int's limit (≈ 2×10⁹) and wrapped around. Use long / long long.",
  'erase-front-in-loop': 'erase(begin()) in a loop is O(N²): every erase moves all the remaining elements. Walk with an index instead (or use a deque).',
  'insert-front-in-loop': 'insert(begin(), x) in a loop is O(N²): every insert moves all the elements. push_back, then reverse once, is O(N).',
  'pass-by-value-copy': 'copies the whole vector on every call; use const vector<int>&',
  'size-minus-one-unsigned': '`size() - 1` is unsigned: on an empty container it wraps around to a huge number. Check `!v.empty()` first, or cast: `(int)v.size() - 1`.',
};

export interface FoundPattern {
  id: PatternId;
  info: PatternInfo;
  /** Lines where it was found. */
  lines: number[];
  /** A real bug to point out (only when certain). */
  warning: string | null;
}

/** What detection needs from the run (null: the code was not run). */
export interface RunFacts {
  warnings: readonly string[];
  /** The traced run (binary search: is the array really sorted?). */
  trace?: readonly TraceEvent[] | null;
}

const num = (e: Expr | null | undefined): number | null => (isNum(e) ? e.value : null);
const isOne = (e: Expr | null) => e === null || num(e) === 1;
const addsOne = (s: LoopShape) => s.update?.kind === 'add' && isOne(s.update.amount);
const isSquareOf = (e: Expr, name: string) => e.kind === 'binary' && e.op === '*' && isVar(e.left, name) && isVar(e.right, name);

/** The condition's comparisons (both sides of `&&`). */
function comparisons(cond: Expr | null): (Expr & { kind: 'binary' })[] {
  if (!cond) return [];
  if (cond.kind === 'logical' && cond.op === '&&') return [...comparisons(cond.left), ...comparisons(cond.right)];
  return cond.kind === 'binary' ? [cond] : [];
}

function multiplyForever(s: LoopShape): boolean {
  if (s.update?.kind !== 'mul' || !s.variable) return false;
  if (num(s.start) === 0) return true;
  return num(s.start) === 1 && isVar(s.update.amount, s.variable);
}

/** `A % B == 0` (either side), with B a variable: returns [A, B]. */
function divisibility(e: Expr): [Expr, Expr & { kind: 'var' }] | null {
  if (e.kind !== 'binary' || e.op !== '==') return null;
  const mod = num(e.right) === 0 ? e.left : num(e.left) === 0 ? e.right : null;
  if (mod?.kind === 'binary' && mod.op === '%' && isVar(mod.right)) return [mod.left, mod.right];
  return null;
}

function innerNotReset(inner: LoopNode, outer: LoopNode): boolean {
  const v = inner.shape.variable;
  if (!v || inner.shape.declaredInLoop) return false;
  const s = inner.shape.stmt;
  if (s.kind === 'for' && s.init) return false; // for(j = 1; …) resets it
  if (declaredIn(outer.shape.stmt.body).has(v)) return false;
  // an assignment `v = …` in the outer body, outside the inner loop, resets it
  const insideInner = new Set(allStatements(s));
  const resets = allStatements(outer.shape.stmt.body)
    .filter((x) => !insideInner.has(x))
    .some((x) => x.kind === 'expr' && x.expr.kind === 'assign' && x.expr.op === '=' && isVar(x.expr.target, v));
  return !resets;
}

export function detectPatterns(program: Program, entry: string, run: RunFacts | null): FoundPattern[] {
  const fn = program.functions.find((f) => f.name === entry);
  if (!fn) return [];
  const found = new Map<PatternId, { lines: Set<number>; warning: string | null }>();
  const add = (id: PatternId, line: number, warning: string | null = null) => {
    const f = found.get(id) ?? { lines: new Set<number>(), warning: null };
    f.lines.add(line);
    f.warning ??= warning;
    found.set(id, f);
  };
  // the functions to look at: the entry and the functions it can call (helpers)
  const functions = [fn, ...program.functions.filter((f) => f !== fn && f.name !== 'main')];
  for (const f of functions) detectIn(program, f, add, f === fn);
  for (const f of functions) {
    for (const r of rangeShapes(f)) {
      // "Needs a sorted array" only when this run's array is certainly not in order
      const first = r.array ? run?.trace?.find((e) => e.vars.some((v) => v.name === r.array && v.array)) : undefined;
      const cells = first?.vars.find((v) => v.name === r.array)?.array?.cells[0] ?? [];
      const nums = cells.map(Number);
      const unsorted = nums.length > 1 && nums.every((x) => Number.isFinite(x)) && nums.some((x, k) => k > 0 && x < (nums[k - 1] as number));
      add('binary-search', r.line, unsorted ? (WARNINGS['binary-search'] ?? null) : null);
    }
    for (const s of allStatements(f.body)) {
      if ((s.kind !== 'while' && s.kind !== 'for') || !s.cond || s.cond.kind !== 'binary' || (s.cond.op !== '<' && s.cond.op !== '<=') || !isVar(s.cond.left) || !isVar(s.cond.right)) continue;
      const i = s.cond.left.name;
      const j = s.cond.right.name;
      if (i === j || rangeShapes(f).some((r) => r.line === s.line)) continue;
      const exprs = [...expressionsIn(s.body), ...(s.kind === 'for' && s.update ? allExpressions(s.update) : [])];
      const moves = (v: string) => exprs.filter((e) => (e.kind === 'incdec' || e.kind === 'assign') && isVar(e.target, v));
      const up = (e: Expr) => (e.kind === 'incdec' && e.op === '++') || (e.kind === 'assign' && e.op === '+=');
      const down = (e: Expr) => (e.kind === 'incdec' && e.op === '--') || (e.kind === 'assign' && e.op === '-=');
      if (moves(i).length > 0 && moves(j).length > 0 && moves(i).every(up) && moves(j).every(down)) add('two-pointers-converge', s.line);
    }
  }
  if (run?.warnings.some((w) => /\bint overflow\b/.test(w))) {
    const line = Number(/^Line (\d+)/.exec(run.warnings.find((w) => /\bint overflow\b/.test(w)) ?? '')?.[1] ?? fn.line);
    add('int-overflow', line, WARNINGS['int-overflow'] ?? null);
  }
  return PATTERNS.filter((p) => found.has(p.id)).map((p) => {
    const f = found.get(p.id) as { lines: Set<number>; warning: string | null };
    return { id: p.id, info: p, lines: [...f.lines].sort((a, b) => a - b), warning: f.warning };
  });
}

type Add = (id: PatternId, line: number, warning?: string | null) => void;

function detectIn(program: Program, fn: FunctionDecl, add: Add, isEntry: boolean): void {
  const params = scalarParams(fn);
  const loops = loopsIn(fn);
  // a size: an int parameter, or a container parameter's size (`nums.size()`)
  const containerParams = new Set(fn.params.filter((p) => p.stl).map((p) => p.name));
  const isParam = (e: Expr | null | undefined) => (isVar(e) && params.has(e.name)) || (e?.kind === 'method' && e.name === 'size' && isVar(e.obj) && containerParams.has(e.obj.name));
  const notReset = new Set<LoopNode>();

  // nested loops first (inner-not-reset hides constant-bound for that loop)
  for (const inner of loops) {
    const parent = inner.parents.at(-1);
    const outer = parent ? loops.find((l) => l.shape.stmt === parent) : undefined;
    if (!outer) continue;
    const o = outer.shape;
    const i = inner.shape;
    const line = i.stmt.line;
    if (i.relation && o.relation && isParam(i.relation.bound) && sameExpr(program, i.relation.bound, o.relation.bound)) add('nested-square', line);
    if (o.variable && i.relation && (i.relation.op === '<' || i.relation.op === '<=') && isVar(i.relation.bound, o.variable) && i.update?.kind === 'add') add('nested-triangle', line);
    if (o.variable && i.relation && (i.relation.op === '>' || i.relation.op === '>=') && isVar(i.relation.bound, o.variable) && i.update?.kind === 'sub') add('nested-down-to-i', line);
    if (innerNotReset(inner, outer)) {
      add('inner-not-reset', line);
      notReset.add(inner);
    }
    if (o.update?.kind === 'div' && o.variable && i.relation && isVar(i.relation.bound, o.variable)) add('nested-halving-outer', line);
  }

  for (const node of loops) {
    const s = node.shape;
    const line = s.stmt.line;
    const v = s.variable;
    const forLoop = s.stmt.kind === 'for';
    if (forLoop && num(s.start) === 1 && s.relation?.op === '<=' && isParam(s.relation.bound) && addsOne(s)) add('counted-1-to-N', line);
    if (forLoop && num(s.start) === 0 && s.relation?.op === '<' && isParam(s.relation.bound) && addsOne(s)) add('counted-0-to-N', line);
    if (!notReset.has(node) && s.relation && isNum(s.relation.bound) && isNum(s.start) && !multiplyForever(s)) add('constant-bound', line);
    if (s.update?.kind === 'div' && s.relation && (s.relation.op === '>' || s.relation.op === '>=') && isNum(s.relation.bound)) add('halving', line);
    if (s.update?.kind === 'mul' && s.relation && (s.relation.op === '<' || s.relation.op === '<=') && (num(s.start) ?? 0) >= 1 && !multiplyForever(s)) add('doubling', line);
    if (multiplyForever(s)) add('infinite-multiply-zero', line, WARNINGS['infinite-multiply-zero'] ?? null);
    const cond = s.stmt.cond;
    if (v && comparisons(cond).some((c) => ((c.op === '<=' || c.op === '<') && isSquareOf(c.left, v)) || ((c.op === '<=' || c.op === '<') && isVar(c.left, v) && c.right.kind === 'call' && c.right.name === 'sqrt'))) {
      add('sqrt-bound', line);
    }
    if (v) {
      // reads of arr[i] (not only written)
      const written = new Set(expressionsIn(s.stmt.body).filter((e) => e.kind === 'assign' && e.op === '=').map((e) => (e as Expr & { kind: 'assign' }).target));
      const reads = [...expressionsIn(s.stmt.body), ...(cond ? allExpressions(cond) : [])].filter((e): e is Expr & { kind: 'index' } => e.kind === 'index' && isVar(e.index, v) && !written.has(e));
      if (reads.length) add('array-index-scan', reads[0]?.line ?? line);
      // return inside the loop, under an if that compares arr[i] with ==
      for (const st of allStatements(s.stmt.body)) {
        if (st.kind !== 'if') continue;
        const compares = allExpressions(st.cond).some((e) => e.kind === 'binary' && e.op === '==' && [e.left, e.right].some((x) => x.kind === 'index' && isVar(x.index, v)));
        if (compares && allStatements(st.then).some((x) => x.kind === 'return')) add('early-return-search', st.line, WARNINGS['early-return-search'] ?? null);
        // if (ar[i] > max) max = ar[i]
        const c = st.cond;
        if (c.kind === 'binary' && (c.op === '>' || c.op === '<')) {
          const cell = c.op === '>' ? c.left : c.right;
          const best = c.op === '>' ? c.right : c.left;
          if (cell.kind === 'index' && isVar(cell.index, v) && isVar(best)) {
            const sets = expressionsIn(st.then).some((e) => e.kind === 'assign' && e.op === '=' && isVar(e.target, best.name) && sameExpr(program, e.value, cell));
            if (sets) add('running-max', st.line);
          }
        }
      }
    }
  }

  // divisibility and factor pairs
  const ifs = allStatements(fn.body).filter((x): x is Stmt & { kind: 'if' } => x.kind === 'if');
  for (const st of ifs) {
    const div = allExpressions(st.cond).map(divisibility).find((d) => d !== null);
    if (!div) continue;
    add('divisibility-check', st.line);
    const [a, b] = div;
    const isPartner = (e: Expr) => e.kind === 'binary' && e.op === '/' && sameExpr(program, e.left, a) && isVar(e.right, b.name);
    const inside = expressionsIn(st.then);
    if (inside.some(isPartner)) {
      const pairCase = inside.some(
        (e) =>
          e.kind === 'binary' &&
          (e.op === '==' || e.op === '!=') &&
          ((isVar(e.left, b.name) && isPartner(e.right)) || (isVar(e.right, b.name) && isPartner(e.left)) || (isSquareOf(e.left, b.name) && sameExpr(program, e.right, a))),
      );
      add('factor-pairs', st.line, pairCase ? null : (WARNINGS['factor-pairs'] ?? null));
    }
  }

  detectStl(fn, add);

  // recursion
  if (isEntry || selfCalls(fn).length) {
    const calls = selfCalls(fn);
    const minusOne = (e: Expr) => e.kind === 'binary' && e.op === '-' && isParam(e.left) && num(e.right) === 1;
    if (calls.length === 1 && calls[0]?.args.some(minusOne)) add('recursion-linear', calls[0].line);
  }

  // ^ where a power looks intended: 2^N, 10^5, x^2 (the numbers written right next to the ^, so
  // `i<=2^N`, which C++ reads as `(i<=2)^N`, counts too)
  for (const e of expressionsIn(fn.body)) {
    if (e.kind !== 'binary' || e.op !== '^') continue;
    const before = num(rightmost(e.left));
    const after = num(leftmost(e.right));
    if ((before ?? 0) >= 2 || after === 2 || after === 3) add('caret-is-xor', e.line, WARNINGS['caret-is-xor'] ?? null);
  }
}

/** The operand written just before / after an operator: `i<=2` → 2, `N+1` → N. */
function rightmost(e: Expr): Expr {
  return e.kind === 'binary' || e.kind === 'logical' ? rightmost(e.right) : e;
}
function leftmost(e: Expr): Expr {
  return e.kind === 'binary' || e.kind === 'logical' ? leftmost(e.left) : e;
}

// ---------- v4-stl patterns and warnings ----------

function detectStl(fn: FunctionDecl, add: Add): void {
  const types = new Map<string, string>();
  for (const p of fn.params) if (p.stl) types.set(p.name, p.stl.k);
  for (const s of allStatements(fn.body)) if (s.kind === 'decl' && s.stl) for (const d of s.decls) types.set(d.name, s.stl.k);
  if (types.size === 0) return;
  const loopsAll = allStatements(fn.body).filter((s): s is Stmt & { kind: 'for' | 'while' | 'dowhile' | 'foreach' } => s.kind === 'for' || s.kind === 'while' || s.kind === 'dowhile' || s.kind === 'foreach');
  const inLoop = new Set(loopsAll.flatMap((l) => [...expressionsIn(l.body), ...(l.kind === 'foreach' ? [] : l.cond ? allExpressions(l.cond) : [])]));
  const isHash = (n: string) => types.get(n) === 'umap' || types.get(n) === 'uset';
  const isMap = (n: string) => ['umap', 'map'].includes(types.get(n) ?? '');
  const all = expressionsIn(fn.body);
  for (const e of all) {
    // seen.find(x) / seen.count(x) / need.count(…) inside a loop
    if (e.kind === 'method' && isVar(e.obj) && isHash(e.obj.name) && ['find', 'count', 'contains'].includes(e.name) && inLoop.has(e)) add('hash-lookup', e.line);
    // m[x]++, ++m[x], m[x] += 1
    const counted = e.kind === 'incdec' && e.op === '++' ? e.target : e.kind === 'assign' && e.op === '+=' && num(e.value) === 1 ? e.target : null;
    if (counted?.kind === 'index' && isVar(counted.array) && isMap(counted.array.name) && inLoop.has(e)) add('frequency-map', e.line);
    // window: X.erase(a[i - k])
    if (e.kind === 'method' && e.name === 'erase' && isVar(e.obj) && types.has(e.obj.name) && e.args.some((a) => allExpressions(a).some((x) => x.kind === 'index' && x.index.kind === 'binary' && x.index.op === '-' && isVar(x.index.right)))) add('sliding-window-map', e.line);
    // v.erase(v.begin()) / v.insert(v.begin(), x) in a loop
    const front = (x: Expr | undefined, v: string) => x?.kind === 'method' && x.name === 'begin' && isVar(x.obj, v);
    if (e.kind === 'method' && isVar(e.obj) && types.get(e.obj.name) === 'vector' && inLoop.has(e)) {
      if (e.name === 'erase' && front(e.args[0], e.obj.name) && e.args.length === 1) add('erase-front-in-loop', e.line, WARNINGS['erase-front-in-loop'] ?? null);
      if (e.name === 'insert' && front(e.args[0], e.obj.name)) add('insert-front-in-loop', e.line, WARNINGS['insert-front-in-loop'] ?? null);
    }
    // i < v.size() - 1: compared unsigned
    if (e.kind === 'binary' && ['<', '<=', '>', '>='].includes(e.op)) {
      const side = [e.left, e.right].find((x) => x.kind === 'binary' && x.op === '-' && x.left.kind === 'method' && x.left.name === 'size');
      if (side) add('size-minus-one-unsigned', e.line, WARNINGS['size-minus-one-unsigned'] ?? null);
    }
  }
  // sort(v.begin(), v.end()), then a loop over v
  const sorts = all.filter((e): e is Expr & { kind: 'call' } => e.kind === 'call' && e.name === 'sort');
  for (const c of sorts) {
    const a = c.args[0];
    const v = a?.kind === 'method' && isVar(a.obj) ? a.obj.name : null;
    if (!v) continue;
    const after = loopsAll.filter((l) => l.start > c.end);
    const scans = after.some((l) => (l.kind === 'foreach' && isVar(l.range, v)) || expressionsIn(l).some((x) => (x.kind === 'index' && isVar(x.array, v)) || (x.kind === 'method' && x.name === 'size' && isVar(x.obj, v))));
    if (scans) add('sort-then-scan', c.line);
  }
  // a container parameter without &, that the function only reads: a copy for nothing
  for (const p of fn.params) {
    if (!p.stl || p.ref || p.stl.k === 'class') continue;
    const changes = all.some(
      (e) =>
        (e.kind === 'method' && isVar(e.obj, p.name) && !['size', 'empty', 'begin', 'end', 'find', 'count', 'at', 'back', 'front', 'contains'].includes(e.name)) ||
        (e.kind === 'assign' && (isVar(e.target, p.name) || (e.target.kind === 'index' && isVar(e.target.array, p.name)))) ||
        (e.kind === 'call' && ['sort', 'reverse', 'swap', 'unique'].includes(e.name) && e.args.some((a) => allExpressions(a).some((x) => isVar(x, p.name)))),
    );
    if (!changes) add('pass-by-value-copy', fn.line, WARNINGS['pass-by-value-copy'] ?? null);
  }
}
