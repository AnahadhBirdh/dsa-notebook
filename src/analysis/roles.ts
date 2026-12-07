// Analyzer v2 (docs/COMPLEXITY.md, "Which code is analysed, and what N is"):
//   focus   which function the verdict is about: never `main` when an algorithm function exists
//   roles   which parameters are SIZES (by what they do, not by their name): array lengths, loop and
//           index bounds, shrinking recursion arguments, the upper end of a range (lo, hi); which are
//           only VALUES (a search key, the base of a power); which are bounded by a size (k ≤ n)

import type { Expr, FunctionDecl, Program, Stmt } from '../playground/ast';

// ---------- small walkers ----------

function* exprsOf(e: Expr): Generator<Expr> {
  yield e;
  switch (e.kind) {
    case 'unary':
    case 'cast':
      yield* exprsOf(e.arg);
      break;
    case 'incdec':
      yield* exprsOf(e.target);
      break;
    case 'binary':
    case 'logical':
      yield* exprsOf(e.left);
      yield* exprsOf(e.right);
      break;
    case 'assign':
      yield* exprsOf(e.target);
      yield* exprsOf(e.value);
      break;
    case 'ternary':
      yield* exprsOf(e.cond);
      yield* exprsOf(e.then);
      yield* exprsOf(e.else);
      break;
    case 'call':
      for (const a of e.args) yield* exprsOf(a);
      break;
    case 'index':
      yield* exprsOf(e.array);
      yield* exprsOf(e.index);
      break;
    case 'member':
    case 'deref':
      yield* exprsOf(e.kind === 'member' ? e.obj : e.arg);
      break;
    case 'method':
      yield* exprsOf(e.obj);
      for (const a of e.args) yield* exprsOf(a);
      break;
    case 'list':
      for (const a of e.items) yield* exprsOf(a);
      break;
    case 'construct':
      for (const a of e.args) yield* exprsOf(a);
      break;
    default:
      break;
  }
}

export function* stmtsOf(s: Stmt): Generator<Stmt> {
  yield s;
  switch (s.kind) {
    case 'block':
      for (const x of s.body) yield* stmtsOf(x);
      break;
    case 'if':
      yield* stmtsOf(s.then);
      if (s.else) yield* stmtsOf(s.else);
      break;
    case 'for':
      if (s.init) yield* stmtsOf(s.init);
      yield* stmtsOf(s.body);
      break;
    case 'while':
    case 'dowhile':
    case 'foreach':
      yield* stmtsOf(s.body);
      break;
    default:
      break;
  }
}

function ownExprs(s: Stmt): Expr[] {
  switch (s.kind) {
    case 'decl':
      return s.decls.flatMap((d) => [...(d.init ? [d.init] : []), ...(d.list ?? []), ...(d.ctor ?? []), ...(d.dims ?? []).filter((x): x is Expr => x !== null)]);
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

/** An expression and every expression inside it. */
export const exprTree = (e: Expr): Expr[] => [...exprsOf(e)];
export const allExprsIn = (s: Stmt): Expr[] => [...stmtsOf(s)].flatMap((x) => ownExprs(x).flatMap((e) => [...exprsOf(e)]));
const varNames = (e: Expr) => new Set([...exprsOf(e)].flatMap((x) => (x.kind === 'var' ? [x.name] : [])));
const isVarE = (e: Expr | null | undefined, name?: string): e is Expr & { kind: 'var' } => e?.kind === 'var' && (name === undefined || e.name === name);

type Loop = Stmt & { kind: 'for' | 'while' | 'dowhile' };
const isLoop = (s: Stmt): s is Loop => s.kind === 'for' || s.kind === 'while' || s.kind === 'dowhile';

/** Calls in a function, in code order. */
export function callsIn(fn: FunctionDecl): (Expr & { kind: 'call' })[] {
  return allExprsIn(fn.body)
    .filter((e): e is Expr & { kind: 'call' } => e.kind === 'call')
    .sort((a, b) => a.start - b.start);
}

// ---------- roles ----------

export interface SizeRoles {
  /** The size inputs (int parameters), in parameter order. */
  sizes: string[];
  /** The letter of each size input (N, M, …) and of each bounded parameter (its own, replaced at the end). */
  letters: Map<string, string>;
  /** Parameters that are at most a size (`k` in maxWindow: it bounds a loop over the array of length n). */
  bounded: Map<string, string>;
  /** A range of the input (`lo`, `hi`): its size is hi − lo + 1; lo is the fixed start. */
  range: { lo: string; hi: string } | null;
  /** Each array parameter's length (a size input). */
  arrayLength: Map<string, string>;
  /** Parameters that are only values (a search key, the base of a power). */
  values: string[];
  /** v4: container parameters whose own length is a size (`vector<int>& nums` → N), and 2D ones whose
   * rows have their own length (`g[i].size()` → M, named `g#cols`); a square one uses N for both. */
  containers: Set<string>;
  /** v4: a sliding window's size (`a[i - k]`, `win.size() > k`): its letter is K. */
  windows: Set<string>;
  /** "N = n (the number of elements in arr)" for each size. */
  describe: string[];
}

const LENGTH_NAMES = /^(n|N|size|len|length|sz|count|cnt)$/;
const LETTERS = ['N', 'M', 'K', 'L', 'P', 'Q'];

/** n → N, m → M; other names stay (used for functions without arrays: `f(int a, int b)` → a, b). */
export function nameLetter(name: string): string {
  return name === 'n' || name === 'm' ? name.toUpperCase() : name;
}

/** `lo`/`hi`-like pair: compared with each other, subtracted, or averaged for a middle. */
function findRange(fn: FunctionDecl, ints: string[]): { lo: string; hi: string } | null {
  const exprs = allExprsIn(fn.body);
  // a recursion that walks an index up to n (`if (i == n) …; f(i + 1, …)`): the range i … n
  const recursive = exprs.some((e) => e.kind === 'call' && e.name === fn.name);
  const cmpOps = recursive ? ['<', '<=', '>', '>=', '==', '!='] : ['<', '<=', '>', '>='];
  for (let a = 0; a < ints.length; a++) {
    for (let b = a + 1; b < ints.length; b++) {
      const lo = ints[a] as string;
      const hi = ints[b] as string;
      const pair = (x: Expr, y: Expr) => (isVarE(x, lo) && isVarE(y, hi)) || (isVarE(x, hi) && isVarE(y, lo));
      const found = exprs.some(
        (e) =>
          e.kind === 'binary' &&
          ((cmpOps.includes(e.op) && pair(e.left, e.right)) || (e.op === '-' && isVarE(e.left, hi) && isVarE(e.right, lo)) || (e.op === '+' && pair(e.left, e.right))),
      );
      if (found) return { lo, hi };
    }
  }
  // named like a range and both used as loop bounds / indexes (merge(arr, low, mid, high))
  // the upper end must bound a loop (merge: j <= high), not just be an index (rangeSum: pf[r])
  const used = new Set(exprs.flatMap((e) => (e.kind === 'var' ? [e.name] : [])));
  const inLoopConds = new Set(
    [...stmtsOf(fn.body)]
      .filter(isLoop)
      .flatMap((s) => {
        const c = s.kind === 'for' ? s.cond : s.cond;
        return c ? [...varNames(c)] : [];
      }),
  );
  const lo = ints.find((p) => /^(lo|low|l|left|start|begin)$/.test(p) && used.has(p));
  const hi = ints.find((p) => /^(hi|high|r|right|end)$/.test(p) && inLoopConds.has(p));
  return lo && hi && ints.indexOf(lo) < ints.indexOf(hi) ? { lo, hi } : null;
}

/** The loop variable a loop counts with (for(i…), or the var its condition tests that the body changes). */
function loopVarOf(s: Loop): string | null {
  if (s.kind === 'for') {
    if (s.init?.kind === 'decl' && s.init.decls[0]) return s.init.decls[0].name;
    if (s.init?.kind === 'expr' && s.init.expr.kind === 'assign' && isVarE(s.init.expr.target)) return s.init.expr.target.name;
  }
  const c = s.kind === 'for' ? s.cond : s.cond;
  if (!c) return null;
  const left = c.kind === 'binary' ? c.left : c.kind === 'logical' && c.left.kind === 'binary' ? c.left.left : null;
  return left && isVarE(left) ? left.name : null;
}

/** Comparisons `v < B` / `v <= B` (also through `&&`): the names in B. */
function boundNames(cond: Expr | null, v: string): Set<string> {
  const out = new Set<string>();
  const walk = (e: Expr | null) => {
    if (!e) return;
    if (e.kind === 'logical' && e.op === '&&') {
      walk(e.left);
      walk(e.right);
      return;
    }
    if (e.kind !== 'binary' || !['<', '<=', '>', '>='].includes(e.op)) return;
    const side = varNames(e.left).has(v) ? e.right : varNames(e.right).has(v) ? e.left : null;
    if (side && ![...exprsOf(side)].some((x) => x.kind === 'index')) for (const n of varNames(side)) out.add(n);
  };
  walk(cond);
  return out;
}

/** Each parsed function's program (so a function's roles can look at the helpers it calls). */
const programOf = new WeakMap<FunctionDecl, Program>();
export function registerProgram(program: Program): void {
  for (const f of program.functions) programOf.set(f, program);
}

const rolesCache = new WeakMap<FunctionDecl, SizeRoles>();
const inProgress = new WeakSet<FunctionDecl>();

export function sizeRoles(fn: FunctionDecl): SizeRoles {
  const cached = rolesCache.get(fn);
  if (cached) return cached;
  inProgress.add(fn);
  try {
    const r = computeRoles(fn);
    rolesCache.set(fn, r);
    return r;
  } finally {
    inProgress.delete(fn);
  }
}

/** `v.size()` (or a row's `g[i].size()`). */
const isSizeCall = (e: Expr) => e.kind === 'method' && e.name === 'size' && e.args.length === 0;

/** The parts of an `&&` condition. */
const conjuncts = (e: Expr): Expr[] => (e.kind === 'logical' && e.op === '&&' ? [...conjuncts(e.left), ...conjuncts(e.right)] : [e]);

function computeRoles(fn: FunctionDecl): SizeRoles {
  const ints = fn.params.filter((p) => !p.dims && !p.stl && (p.type === 'int' || p.type === 'll')).map((p) => p.name);
  const arrays = fn.params.filter((p) => p.dims).map((p) => p.name);
  const vectors = new Set(fn.params.filter((p) => p.stl?.k === 'vector').map((p) => p.name));
  const range = findRange(fn, ints);
  const loops = [...stmtsOf(fn.body)].filter(isLoop);

  // values: compared with an array cell (a search key, a target sum)
  const exprs = allExprsIn(fn.body);
  const comparedWithData = new Set<string>();
  for (const e of exprs) {
    if (e.kind !== 'binary' || !['==', '!=', '<', '<=', '>', '>='].includes(e.op)) continue;
    const reads = (x: Expr) => [...exprsOf(x)].some((y) => y.kind === 'index');
    if (reads(e.left)) for (const n of varNames(e.right)) comparedWithData.add(n);
    if (reads(e.right)) for (const n of varNames(e.left)) comparedWithData.add(n);
  }

  // locals that come from a parameter (high = n - 1): a loop bound on them is a bound on the parameter
  const derived = new Map<string, Set<string>>();
  const derive = (name: string, from: Expr) => {
    const ps = [...varNames(from)].filter((n) => ints.includes(n) && n !== name);
    if (ps.length) derived.set(name, new Set([...(derived.get(name) ?? []), ...ps]));
  };
  for (const s of stmtsOf(fn.body)) {
    if (s.kind === 'decl') for (const d of s.decls) if (d.init) derive(d.name, d.init);
    // also `i = n - 1;` (a loop variable declared earlier, or set in for(…))
    if (s.kind === 'expr' && s.expr.kind === 'assign' && s.expr.op === '=' && isVarE(s.expr.target) && !ints.includes(s.expr.target.name)) derive(s.expr.target.name, s.expr.value);
  }
  const paramsIn = (names: Iterable<string>) => {
    const out = new Set<string>();
    for (const n of names) {
      if (ints.includes(n)) out.add(n);
      for (const p of derived.get(n) ?? []) out.add(p);
    }
    return out;
  };

  const candidates = new Set<string>();
  for (const s of loops) {
    const cond = s.kind === 'for' ? s.cond : s.cond;
    if (!cond) continue;
    // `i < k && i < v.size()`: the container's size already bounds the loop; k only limits it
    const parts = conjuncts(cond);
    const sized = parts.length > 1 && parts.some((x) => exprTree(x).some(isSizeCall));
    for (const part of parts) {
      if (sized && !exprTree(part).some(isSizeCall)) continue;
      for (const p of paramsIn(varNames(part))) if (!comparedWithData.has(p)) candidates.add(p);
    }
  }
  // a sliding window's size: `a[i - k]` on the input, or `win.size() > k`
  const windows = new Set<string>();
  for (const e of exprs) {
    if (e.kind === 'index' && e.index.kind === 'binary' && e.index.op === '-' && isVarE(e.index.right) && ints.includes(e.index.right.name) && isVarE(e.index.left)) {
      const base = e.array.kind === 'var' ? e.array.name : null;
      if (base && arrays.includes(base)) windows.add(e.index.right.name);
    }
    if (e.kind === 'binary' && ['>', '>=', '<', '<='].includes(e.op)) {
      const [a, b] = isSizeCall(e.left) ? [e.left, e.right] : isSizeCall(e.right) ? [e.right, e.left] : [null, null];
      if (a && b && isVarE(b) && ints.includes(b.name)) windows.add(b.name);
    }
  }
  for (const w of windows) if (!comparedWithData.has(w)) candidates.add(w);
  // the size of a local array (int arr[N], long d[N][N])
  for (const s of stmtsOf(fn.body)) {
    if (s.kind !== 'decl') continue;
    for (const d of s.decls) for (const dim of d.dims ?? []) if (dim) for (const p of paramsIn(varNames(dim))) if (!comparedWithData.has(p)) candidates.add(p);
  }
  // recursion: an argument that shrinks (n - 1, n / 2)
  for (const call of exprs.filter((e): e is Expr & { kind: 'call' } => e.kind === 'call' && e.name === fn.name)) {
    call.args.forEach((arg, k) => {
      const p = fn.params[k];
      if (!p || p.dims || !ints.includes(p.name)) return;
      if (arg.kind === 'binary' && (arg.op === '-' || arg.op === '/') && isVarE(arg.left, p.name)) candidates.add(p.name);
      // Euclid: gcd(b, a % b): the remainder argument shrinks
      if (arg.kind === 'binary' && arg.op === '%' && isVarE(arg.right, p.name)) candidates.add(p.name);
    });
  }
  // a parameter passed where a helper expects a size (reverseRange(a, 0, n - 1): n is a range end there)
  const program = programOf.get(fn);
  if (program) {
    for (const call of exprs.filter((e): e is Expr & { kind: 'call' } => e.kind === 'call' && e.name !== fn.name)) {
      const callee = program.functions.find((f) => f.name === call.name);
      if (!callee || inProgress.has(callee)) continue;
      const cr = sizeRoles(callee);
      call.args.forEach((arg, k) => {
        const cp = callee.params[k];
        if (!cp || cp.dims) return;
        if (!(cr.sizes.includes(cp.name) || cr.range?.lo === cp.name || cr.bounded.has(cp.name))) return;
        for (const p of paramsIn(varNames(arg))) if (!comparedWithData.has(p)) candidates.add(p);
      });
    }
  }
  if (range) {
    candidates.delete(range.lo);
    candidates.add(range.hi);
  }
  // `k = k % n`: k is at most n (rotate by k)
  const modBounded = new Map<string, string>();
  for (const e of exprs) {
    if (e.kind !== 'assign' || e.op !== '=' || !isVarE(e.target) || !ints.includes(e.target.name)) continue;
    const v = e.value;
    if (v.kind === 'binary' && v.op === '%' && isVarE(v.right) && ints.includes(v.right.name) && v.right.name !== e.target.name) modBounded.set(e.target.name, v.right.name);
  }

  // each array's length: the bound of the loops whose variable indexes it
  const arrayLength = new Map<string, string>();
  const boundsArrayOf = new Map<string, Set<string>>(); // param → arrays it bounds a loop over
  for (const a of arrays) {
    const found: string[] = [];
    for (const s of loops) {
      const v = loopVarOf(s);
      if (!v) continue;
      const indexes = allExprsIn(s.body)
        .concat(s.kind === 'for' && s.cond ? [...exprsOf(s.cond)] : s.kind !== 'for' ? [...exprsOf(s.cond)] : [])
        .some((e) => e.kind === 'index' && varNames(e.index).has(v) && (isVarE(e.array, a) || (e.array.kind === 'index' && isVarE(e.array.array, a))));
      if (!indexes) continue;
      for (const p of paramsIn(boundNames(s.kind === 'for' ? s.cond : s.cond, v))) {
        if (!candidates.has(p)) continue;
        found.push(p);
        boundsArrayOf.set(p, (boundsArrayOf.get(p) ?? new Set()).add(a));
      }
    }
    // a vector knows its own length: only a loop bound that indexes it can name another parameter as
    // it; or, when the function works on a range (lo, hi) of it and never reads its .size(), the
    // range end (mergeSort(vector<int>& a, int l, int r): a has r + 1 elements, like int a[])
    const readsOwnSize = exprs.some((e) => isSizeCall(e) && e.kind === 'method' && isVarE(e.obj, a));
    const pick = vectors.has(a)
      ? (found.find((p) => LENGTH_NAMES.test(p) && !windows.has(p)) ?? (range && !readsOwnSize ? range.hi : null))
      : ((range && found.includes(range.hi) ? range.hi : null) ?? found.find((p) => LENGTH_NAMES.test(p)) ?? found.find((p) => !windows.has(p)) ?? found[0] ?? (range ? range.hi : null) ?? [...candidates].find((p) => LENGTH_NAMES.test(p)) ?? (candidates.size === 1 ? [...candidates][0] : null));
    if (pick) arrayLength.set(a, pick);
  }
  // a vector whose length no parameter gives: its own size is the input size (N = nums.size())
  const containers = new Set<string>();
  for (const a of arrays) if (vectors.has(a) && !arrayLength.has(a)) containers.add(a);
  for (const a of containers) arrayLength.set(a, a);
  // 2D: a row's own length (`g[i].size()`) is a second size; otherwise the grid is square
  const cols = new Set<string>();
  for (const a of containers) {
    const levels = fn.params.find((p) => p.name === a)?.dims?.length ?? 1;
    if (levels < 2) continue;
    if (exprs.some((e) => isSizeCall(e) && e.kind === 'method' && e.obj.kind === 'index' && isVarE(e.obj.array, a))) cols.add(a);
  }

  // a candidate that only bounds loops over arrays whose length is ANOTHER parameter is at most it
  const bounded = new Map<string, string>();
  const lengths = new Set(arrayLength.values());
  for (const p of candidates) {
    if (lengths.has(p) || (range && p === range.hi)) continue;
    const over = boundsArrayOf.get(p);
    if (!over || over.size === 0) continue;
    const owner = arrayLength.get([...over][0] as string);
    if (owner && owner !== p) bounded.set(p, owner);
  }
  for (const [p, owner] of modBounded) if (candidates.has(owner) || lengths.has(owner)) bounded.set(p, owner);
  // a simple loop (no loop inside or around it) up to `N - R` only makes sense when R ≤ N (nCr's
  // (N−R)! loop); a nested `i <= n - m` (pattern search) keeps both sizes
  for (const s of loops) {
    const nested = loops.some((o) => o !== s && ([...stmtsOf(o.body)].includes(s) || [...stmtsOf(s.body)].includes(o)));
    if (nested) continue;
    const cond = s.kind === 'for' ? s.cond : s.cond;
    if (!cond || cond.kind !== 'binary' || !['<', '<='].includes(cond.op)) continue;
    const b = cond.right.kind === 'binary' ? cond.right : null;
    if (!b || b.op !== '-' || !isVarE(b.left) || !isVarE(b.right)) continue;
    const q = b.left.name;
    const r = b.right.name;
    if (q !== r && candidates.has(q) && candidates.has(r) && !lengths.has(r) && !bounded.has(q)) bounded.set(r, q);
  }
  // `fact(N - R)`: a difference passed as a helper's size only makes sense when R ≤ N (nCr)
  if (program) {
    for (const call of exprs.filter((e): e is Expr & { kind: 'call' } => e.kind === 'call' && e.name !== fn.name)) {
      const callee = program.functions.find((f) => f.name === call.name);
      if (!callee || inProgress.has(callee)) continue;
      const cr = sizeRoles(callee);
      call.args.forEach((arg, k) => {
        const cp = callee.params[k];
        if (!cp || !cr.sizes.includes(cp.name)) return;
        if (arg.kind !== 'binary' || arg.op !== '-' || !isVarE(arg.left) || !isVarE(arg.right)) return;
        const q = arg.left.name;
        const r = arg.right.name;
        if (q !== r && candidates.has(q) && candidates.has(r) && !lengths.has(r) && !bounded.has(q)) bounded.set(r, q);
      });
    }
  }
  const sizes: string[] = [];
  for (const p of fn.params) {
    if (containers.has(p.name)) {
      sizes.push(p.name);
      if (cols.has(p.name)) sizes.push(`${p.name}#cols`);
    } else if (ints.includes(p.name) && candidates.has(p.name) && !bounded.has(p.name)) sizes.push(p.name);
  }

  // letters: sizes are N, M, K, … whatever they are called (n → N, m → M when free), so a
  // renamed variable gives the same answer (docs/ROBUSTNESS.md, style variants)
  const letters = new Map<string, string>();
  const used = new Set<string>();
  // a container's length is N (the first one), its rows' length M; a window's size K
  const firstContainer = sizes.find((p) => containers.has(p));
  const preferred = (p: string) =>
    containers.has(p) ? (p === firstContainer ? 'N' : null) : p.endsWith('#cols') ? 'M' : windows.has(p) ? 'K' : /^[nN]$/.test(p) && !firstContainer ? 'N' : /^[mM]$/.test(p) && !firstContainer ? 'M' : null;
  for (const p of sizes) {
    const want = preferred(p);
    if (want && !used.has(want)) {
      used.add(want);
      letters.set(p, want);
    }
  }
  for (const p of sizes) {
    if (letters.has(p)) continue;
    const l = LETTERS.find((x) => !used.has(x) && !sizes.some((q) => q !== p && preferred(q) === x)) ?? LETTERS.find((x) => !used.has(x)) ?? p;
    used.add(l);
    letters.set(p, l);
  }
  for (const p of bounded.keys()) letters.set(p, `${p}__bounded`);

  const describe = sizes.map((p) => {
    const l = letters.get(p) as string;
    if (containers.has(p)) return `${l} = ${p}.size() (the number of elements in ${p})`;
    if (p.endsWith('#cols')) return `${l} = the length of each row of ${p.slice(0, -5)}`;
    if (windows.has(p)) return `${l} = ${p} (the size of the window)`;
    if (range && p === range.hi) return `${l} = ${range.hi} − ${range.lo} + 1 (the size of the range)`;
    const arrs = [...arrayLength.entries()].filter(([, q]) => q === p).map(([a]) => a);
    return arrs.length ? `${l} = ${p} (the number of elements in ${arrs.join(' and ')})` : l === p ? '' : `${l} = ${p}`;
  }).filter((x) => x !== '');
  const values = ints.filter((p) => !sizes.includes(p) && !bounded.has(p) && !(range && p === range.lo));
  return { sizes, letters, bounded, range, arrayLength, values, describe, containers, windows };
}

// ---------- focus ----------

export interface Focus {
  /** The function the verdict is about (null: only `main`, with fixed data). */
  focus: string | null;
  /** Other algorithm functions `main` calls (each gets its own card). */
  others: string[];
  /** "`main` only sets up fixed example data and calls `binarySearch`. …" */
  mainNote: string | null;
  /** The program is only `main` with fixed data: nothing grows. */
  fixed: boolean;
}

export const FIXED_REASON = 'The input is fixed: nothing grows, so there is no N.';

/** Functions reached from `start` (calls in code order, depth first), without `start`. */
function reachable(program: Program, start: FunctionDecl): FunctionDecl[] {
  const out: FunctionDecl[] = [];
  const visit = (fn: FunctionDecl) => {
    for (const c of callsIn(fn)) {
      const callee = program.functions.find((f) => f.name === c.name);
      if (!callee || callee === start || out.includes(callee)) continue;
      out.push(callee);
      visit(callee);
    }
  };
  visit(start);
  return out;
}

export function chooseFocus(program: Program, picked?: string | null): Focus {
  const fns = program.functions.filter((f) => f.name !== 'main');
  const main = program.functions.find((f) => f.name === 'main');
  const withSize = (f: FunctionDecl) => sizeRoles(f).sizes.length > 0;
  if (picked && picked !== 'main' && fns.some((f) => f.name === picked)) {
    const calls = main ? callsIn(main).map((c) => c.name) : [];
    const note = main && reachable(program, main).some((f) => f.name === picked) ? `\`main\` only sets up fixed example data and calls ${[...new Set(calls.filter((n) => fns.some((f) => f.name === n)))].map((n) => `\`${n}\``).join(', ')}. Its own time is constant; the complexity that matters is \`${picked}\`'s.` : null;
    return { focus: picked, others: [], mainNote: note, fixed: false };
  }
  if (main) {
    const called = reachable(program, main);
    const algos = called.filter(withSize);
    if (algos.length === 0) {
      if (fns.length === 0 || called.length === 0) return { focus: null, others: [], mainNote: `\`main\` works on fixed data. ${FIXED_REASON}`, fixed: true };
      return { focus: (called[0] as FunctionDecl).name, others: [], mainNote: null, fixed: false };
    }
    const focus = (algos[0] as FunctionDecl).name;
    const direct = callsIn(main).map((c) => c.name).filter((n, k, all) => all.indexOf(n) === k && fns.some((f) => f.name === n));
    return {
      focus,
      others: algos.slice(1).map((f) => f.name).filter((n) => direct.includes(n)),
      mainNote: `\`main\` only sets up fixed example data and calls ${direct.map((n) => `\`${n}\``).join(', ') || `\`${focus}\``}. Its own time is constant; the complexity that matters is \`${focus}\`'s.`,
      fixed: false,
    };
  }
  if (fns.length === 0) return { focus: null, others: [], mainNote: null, fixed: true };
  // no main: a function no other function calls (the top of the call graph), preferring one with a size
  const calledByOthers = new Set(fns.flatMap((f) => callsIn(f).filter((c) => c.name !== f.name).map((c) => c.name)));
  const roots = fns.filter((f) => !calledByOthers.has(f.name));
  const pick = roots.find(withSize) ?? roots[0] ?? fns.find(withSize) ?? (fns[0] as FunctionDecl);
  return { focus: pick.name, others: [], mainNote: null, fixed: false };
}

// ---------- fixed-size arrays that a growing index can overflow ----------

export interface FixedArrayRisk {
  /** The function that declares it. */
  fn: string;
  name: string;
  type: string;
  size: number;
  /** written (merge writes past the end) or only read */
  writes: boolean;
  /** "temp has a fixed size of 100: for more than 100 elements merge writes past the end of temp (out of range). …" */
  warning: string;
}

/** The variables that grow with N in a function: variables of loops with a non-constant bound, and
 * counters (k++) inside such loops. */
function growingIndexVars(fn: FunctionDecl): Set<string> {
  const out = new Set<string>();
  for (const s of stmtsOf(fn.body)) {
    if (!isLoop(s)) continue;
    const cond = s.kind === 'for' ? s.cond : s.cond;
    if (!cond) continue;
    const constantBound = [...exprsOf(cond)].every((e) => e.kind !== 'var' || e.name === loopVarOf(s));
    if (constantBound) continue;
    const v = loopVarOf(s);
    if (v) out.add(v);
    for (const e of allExprsIn(s.body)) {
      if (e.kind === 'incdec' && e.target.kind === 'var' && e.op === '++') out.add(e.target.name);
      if (e.kind === 'assign' && e.target.kind === 'var' && e.op === '+=') out.add(e.target.name);
    }
  }
  return out;
}

const TYPE_NAMES: Record<string, string> = { int: 'int', ll: 'long long', double: 'double', bool: 'bool' };

/** Local arrays with a written size (`int temp[100]`) indexed by something that grows with N, in the
 * focus function and every function it calls. */
export function fixedArrayRisks(program: Program, focus: string): FixedArrayRisk[] {
  const start = program.functions.find((f) => f.name === focus);
  if (!start) return [];
  const fns = [start, ...reachable(program, start)];
  const out: FixedArrayRisk[] = [];
  for (const fn of fns) {
    const growing = growingIndexVars(fn);
    const exprs = allExprsIn(fn.body);
    for (const s of stmtsOf(fn.body)) {
      if (s.kind !== 'decl') continue;
      for (const d of s.decls) {
        if (!d.dims || d.dims.length !== 1 || d.dims[0]?.kind !== 'num') continue;
        const size = d.dims[0].value;
        const indexes = exprs.filter((e): e is Expr & { kind: 'index' } => e.kind === 'index' && isVarE(e.array, d.name));
        const grows = (e: Expr) => {
          const x = e.kind === 'incdec' ? e.target : e.kind === 'binary' && (e.op === '+' || e.op === '-') && e.right.kind === 'num' ? e.left : e;
          return x.kind === 'var' && growing.has(x.name);
        };
        const risky = indexes.filter((e) => grows(e.index));
        if (risky.length === 0) continue;
        const writes = exprs.some((e) => e.kind === 'assign' && e.target.kind === 'index' && isVarE(e.target.array, d.name) && grows(e.target.index));
        const roles = sizeRoles(fn);
        const sizeExpr = roles.range ? `${roles.range.hi} - ${roles.range.lo} + 1` : (roles.sizes[0] ?? 'n');
        const type = TYPE_NAMES[s.type] ?? s.type;
        out.push({
          fn: fn.name,
          name: d.name,
          type,
          size,
          writes,
          warning: `${d.name} has a fixed size of ${size}: for more than ${size} elements ${fn.name} ${writes ? 'writes' : 'reads'} past the end of ${d.name} (out of range). Use ${type} ${d.name}[${sizeExpr}]; then extra space is O(N).`,
        });
      }
    }
  }
  return out;
}
