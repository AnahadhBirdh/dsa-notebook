// Small helpers over the playground's syntax tree, used by "Explain my code"
// (docs/EXPLAIN_MY_CODE.md): walking it, quoting the student's code, and reading the shape of a loop
// (its variable, start, condition and how the variable changes each round).

import type { Expr, FunctionDecl, Program, Stmt } from '../../playground/ast';

export type LoopStmt = Stmt & { kind: 'for' | 'while' | 'dowhile' };

export const isLoop = (s: Stmt): s is LoopStmt => s.kind === 'for' || s.kind === 'while' || s.kind === 'dowhile';

/** The student's own text for a node. */
export const textOf = (program: Program, node: { start: number; end: number }): string => program.source.slice(node.start, node.end);

/** The (1-based) line where a node ends. */
export function endLine(program: Program, node: { start: number; end: number; line: number }): number {
  const inside = program.source.slice(node.start, Math.max(node.start, node.end - 1));
  return node.line + (inside.match(/\n/g)?.length ?? 0);
}

/** The statements directly inside a statement (a block's body, a loop's body, an if's branches). */
export function childStatements(s: Stmt): Stmt[] {
  switch (s.kind) {
    case 'block':
      return s.body;
    case 'for':
      return [...(s.init ? [s.init] : []), s.body];
    case 'while':
    case 'dowhile':
    case 'foreach':
      return [s.body];
    case 'if':
      return [s.then, ...(s.else ? [s.else] : [])];
    default:
      return [];
  }
}

/** Every statement inside `s` (itself included), depth first, in code order. */
export function allStatements(s: Stmt): Stmt[] {
  return [s, ...childStatements(s).flatMap(allStatements)];
}

/** The expressions written directly in a statement (not in the statements inside it). */
export function ownExpressions(s: Stmt): Expr[] {
  switch (s.kind) {
    case 'decl':
      return s.decls.flatMap((d) => [...(d.init ? [d.init] : []), ...(d.list ?? []), ...(d.ctor ?? []), ...(d.dims ?? []).filter((x): x is Expr => x !== null)]);
    case 'foreach':
      return [s.range];
    case 'expr':
      return [s.expr];
    case 'if':
      return [s.cond];
    case 'for':
      return [...(s.cond ? [s.cond] : []), ...(s.update ? [s.update] : [])];
    case 'while':
    case 'dowhile':
      return [s.cond];
    case 'return':
      return s.value ? [s.value] : [];
    default:
      return [];
  }
}

/** An expression and every expression inside it. */
export function allExpressions(e: Expr): Expr[] {
  switch (e.kind) {
    case 'unary':
    case 'cast':
      return [e, ...allExpressions(e.arg)];
    case 'incdec':
      return [e, ...allExpressions(e.target)];
    case 'binary':
    case 'logical':
      return [e, ...allExpressions(e.left), ...allExpressions(e.right)];
    case 'assign':
      return [e, ...allExpressions(e.target), ...allExpressions(e.value)];
    case 'ternary':
      return [e, ...allExpressions(e.cond), ...allExpressions(e.then), ...allExpressions(e.else)];
    case 'call':
      return [e, ...e.args.flatMap(allExpressions)];
    case 'index':
      return [e, ...allExpressions(e.array), ...allExpressions(e.index)];
    case 'member':
      return [e, ...allExpressions(e.obj)];
    case 'deref':
      return [e, ...allExpressions(e.arg)];
    case 'method':
      return [e, ...allExpressions(e.obj), ...e.args.flatMap(allExpressions)];
    case 'list':
      return [e, ...e.items.flatMap(allExpressions)];
    case 'construct':
      return [e, ...e.args.flatMap(allExpressions)];
    default:
      return [e];
  }
}

/** Every expression anywhere inside a statement. */
export function expressionsIn(s: Stmt): Expr[] {
  return allStatements(s).flatMap((x) => ownExpressions(x).flatMap(allExpressions));
}

export const isVar = (e: Expr | null | undefined, name?: string): e is Expr & { kind: 'var' } => e?.kind === 'var' && (name === undefined || e.name === name);
export const isNum = (e: Expr | null | undefined): e is Expr & { kind: 'num' } => e?.kind === 'num';

/** Same expression, ignoring spaces (`N/i` = `N / i`). */
export function sameExpr(program: Program, a: Expr, b: Expr): boolean {
  return textOf(program, a).replace(/\s+/g, '') === textOf(program, b).replace(/\s+/g, '');
}

// ---------- loops ----------

export type UpdateKind = 'add' | 'sub' | 'mul' | 'div' | 'other';

export interface LoopShape {
  stmt: LoopStmt;
  /** The loop variable (the one the condition tests and the loop changes). */
  variable: string | null;
  /** Its start value, when the loop (for-init) or the code just before it sets it. */
  start: Expr | null;
  /** Declared in the for(...) itself. */
  declaredInLoop: boolean;
  /** `i < bound` / `i <= bound` / `i > bound` / `i >= bound` (the variable on the left). */
  relation: { op: '<' | '<=' | '>' | '>='; bound: Expr } | null;
  /** How the variable changes each round: i++ (add 1), i = i*2 (mul 2), i /= k (div k), … */
  update: { kind: UpdateKind; amount: Expr | null; expr: Expr } | null;
}

/** `i++`, `i += 2`, `i = i*2`, `i /= 2`, `i = i - 1` → how `name` changes. */
function updateOf(e: Expr, name: string): LoopShape['update'] {
  if (e.kind === 'incdec' && isVar(e.target, name)) return { kind: e.op === '++' ? 'add' : 'sub', amount: null, expr: e };
  if (e.kind !== 'assign' || !isVar(e.target, name)) return null;
  const byOp: Record<string, UpdateKind> = { '+=': 'add', '-=': 'sub', '*=': 'mul', '/=': 'div' };
  if (e.op in byOp) return { kind: byOp[e.op] as UpdateKind, amount: e.value, expr: e };
  if (e.op === '=' && e.value.kind === 'binary' && isVar(e.value.left, name)) {
    const ops: Record<string, UpdateKind> = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div' };
    const kind = ops[e.value.op];
    if (kind) return { kind, amount: e.value.right, expr: e };
  }
  if (e.op === '=' && e.value.kind === 'binary' && e.value.op === '*' && isVar(e.value.right, name)) return { kind: 'mul', amount: e.value.left, expr: e };
  return { kind: 'other', amount: null, expr: e };
}

/** The variable a condition tests: `i <= N`, `i*i <= N`, `N >= i`… */
function conditionVariable(cond: Expr | null): string | null {
  if (!cond) return null;
  if (cond.kind === 'binary' && ['<', '<=', '>', '>=', '!='].includes(cond.op)) {
    const side = (x: Expr): string | null => (isVar(x) ? x.name : x.kind === 'binary' && x.op === '*' && isVar(x.left) && isVar(x.right, x.left.name) ? x.left.name : null);
    return side(cond.left) ?? side(cond.right);
  }
  if (cond.kind === 'logical') return conditionVariable(cond.left);
  return null;
}

/** Any variable named in an expression (for conditions like `(i<=2)^N`). */
function firstVariable(e: Expr | null): string | null {
  if (!e) return null;
  const v = allExpressions(e).find((x): x is Expr & { kind: 'var' } => x.kind === 'var');
  return v?.name ?? null;
}

/** The assignment to `name` written directly in a loop body (a while loop's update). */
function bodyUpdate(body: Stmt, name: string): LoopShape['update'] {
  const stmts = body.kind === 'block' ? body.body : [body];
  for (let k = stmts.length - 1; k >= 0; k--) {
    const s = stmts[k] as Stmt;
    if (s.kind === 'expr') {
      const u = updateOf(s.expr, name);
      if (u) return u;
    }
  }
  return null;
}

/** The value `name` gets in `before` (the statements before the loop, nearest first). */
function startBefore(before: readonly Stmt[], name: string): Expr | null {
  for (let k = before.length - 1; k >= 0; k--) {
    const s = before[k] as Stmt;
    if (s.kind === 'decl') {
      const d = s.decls.find((x) => x.name === name);
      if (d) return d.init;
    }
    if (s.kind === 'expr' && s.expr.kind === 'assign' && s.expr.op === '=' && isVar(s.expr.target, name)) return s.expr.value;
  }
  return null;
}

/**
 * The shape of a loop. `before` = the statements before it in the same block (to find where a while
 * loop's variable starts).
 */
export function loopShape(stmt: LoopStmt, before: readonly Stmt[] = []): LoopShape {
  const cond = stmt.kind === 'for' ? stmt.cond : stmt.cond;
  let variable: string | null = null;
  let start: Expr | null = null;
  let declaredInLoop = false;
  let update: LoopShape['update'] = null;
  if (stmt.kind === 'for') {
    const init = stmt.init;
    if (init?.kind === 'decl' && init.decls[0]) {
      variable = init.decls[0].name;
      start = init.decls[0].init;
      declaredInLoop = true;
    } else if (init?.kind === 'expr' && init.expr.kind === 'assign' && isVar(init.expr.target)) {
      variable = init.expr.target.name;
      start = init.expr.value;
    }
    variable ??= conditionVariable(cond) ?? firstVariable(cond);
    if (stmt.update && variable) update = updateOf(stmt.update, variable);
  } else {
    variable = conditionVariable(cond) ?? firstVariable(cond);
  }
  if (variable && !update) update = bodyUpdate(stmt.body, variable);
  if (variable && !start && !declaredInLoop) start = startBefore(before, variable);
  let relation: LoopShape['relation'] = null;
  if (cond?.kind === 'binary' && variable && ['<', '<=', '>', '>='].includes(cond.op)) {
    const op = cond.op as '<' | '<=' | '>' | '>=';
    if (isVar(cond.left, variable)) relation = { op, bound: cond.right };
    else if (isVar(cond.right, variable)) relation = { op: ({ '<': '>', '<=': '>=', '>': '<', '>=': '<=' } as const)[op], bound: cond.left };
  }
  return { stmt, variable, start, declaredInLoop, relation, update };
}

/** Every loop in a function with the loops around it (outermost first) and its shape. */
export interface LoopNode {
  shape: LoopShape;
  parents: LoopStmt[];
  /** The statements around the loop: the outer loops' bodies before it, the function before that. */
  depth: number;
}

export function loopsIn(fn: FunctionDecl): LoopNode[] {
  const out: LoopNode[] = [];
  const visit = (stmts: readonly Stmt[], parents: LoopStmt[]) => {
    stmts.forEach((s, k) => {
      const before = stmts.slice(0, k);
      if (isLoop(s)) {
        out.push({ shape: loopShape(s, before), parents, depth: parents.length });
        const inner = s.body.kind === 'block' ? s.body.body : [s.body];
        visit(s.kind === 'for' && s.init ? [s.init, ...inner] : inner, [...parents, s]);
      } else if (s.kind === 'block') {
        visit(s.body, parents);
      } else {
        for (const c of childStatements(s)) visit(c.kind === 'block' ? c.body : [c], parents);
      }
    });
  };
  visit(fn.body.body, []);
  return out;
}

/** The variables declared anywhere inside a statement. */
export function declaredIn(s: Stmt): Set<string> {
  return new Set(allStatements(s).flatMap((x) => (x.kind === 'decl' ? x.decls.map((d) => d.name) : [])));
}

/** The scalar (non-array) parameters of a function: the "input sizes" like N. */
export const scalarParams = (fn: FunctionDecl): Set<string> => new Set(fn.params.filter((p) => !p.dims).map((p) => p.name));
export const arrayParams = (fn: FunctionDecl): Set<string> => new Set(fn.params.filter((p) => p.dims).map((p) => p.name));

/** Calls `fn` makes to itself. */
export function selfCalls(fn: FunctionDecl): (Expr & { kind: 'call' })[] {
  return expressionsIn(fn.body).filter((e): e is Expr & { kind: 'call' } => e.kind === 'call' && e.name === fn.name);
}

// ---------- a shrinking range (binary search) ----------

export interface RangeShape {
  lo: string;
  hi: string;
  mid: string;
  /** The array read at mid (arr[mid]). */
  array: string | null;
  /** The loop's line (a loop), or the function's line (recursion). */
  line: number;
  recursive: boolean;
}

const halves = (e: Expr, lo: string, hi: string): boolean => {
  const names = new Set(allExpressions(e).flatMap((x) => (x.kind === 'var' ? [x.name] : [])));
  return names.has(lo) && names.has(hi) && allExpressions(e).some((x) => x.kind === 'binary' && ((x.op === '/' && isNum(x.right) && x.right.value === 2) || (x.op === '>>' && isNum(x.right) && x.right.value === 1)));
};

/** `mid` = (lo + hi) / 2 (or lo + (hi − lo) / 2) somewhere in `s`. */
function midIn(s: Stmt, lo: string, hi: string): string | null {
  for (const x of allStatements(s)) {
    if (x.kind === 'decl') for (const d of x.decls) if (d.init && halves(d.init, lo, hi)) return d.name;
    if (x.kind === 'expr' && x.expr.kind === 'assign' && x.expr.op === '=' && isVar(x.expr.target) && halves(x.expr.value, lo, hi)) return x.expr.target.name;
  }
  return null;
}

const arrayAt = (s: Stmt, mid: string): string | null => {
  const e = expressionsIn(s).find((x): x is Expr & { kind: 'index' } => x.kind === 'index' && isVar(x.index, mid) && isVar(x.array));
  return e && e.array.kind === 'var' ? e.array.name : null;
};

/** Binary-search shapes in a function: `while (lo <= hi) { mid = …/2; … lo = mid + 1 / hi = mid − 1 }`,
 * or a recursive function on a range (lo, hi) with a middle. */
export function rangeShapes(fn: FunctionDecl): RangeShape[] {
  const out: RangeShape[] = [];
  for (const s of allStatements(fn.body)) {
    if (!isLoop(s) || !s.cond || s.cond.kind !== 'binary' || (s.cond.op !== '<=' && s.cond.op !== '<') || !isVar(s.cond.left) || !isVar(s.cond.right)) continue;
    const lo = s.cond.left.name;
    const hi = s.cond.right.name;
    const mid = midIn(s.body, lo, hi);
    if (!mid) continue;
    const moves = expressionsIn(s.body).filter((e) => e.kind === 'assign' && isVar(e.target) && (e.target.name === lo || e.target.name === hi));
    if (moves.length === 0 || !moves.every((e) => e.kind === 'assign' && allExpressions(e.value).some((x) => isVar(x, mid)))) continue;
    out.push({ lo, hi, mid, array: arrayAt(s.body, mid), line: s.line, recursive: false });
  }
  if (selfCalls(fn).length > 0) {
    const ints = fn.params.filter((p) => !p.dims).map((p) => p.name);
    for (let a = 0; a < ints.length; a++) {
      for (let b = a + 1; b < ints.length; b++) {
        const mid = midIn(fn.body, ints[a] as string, ints[b] as string);
        // a search reads the middle (arr[mid]); merge sort only splits at it
        if (mid && arrayAt(fn.body, mid)) out.push({ lo: ints[a] as string, hi: ints[b] as string, mid, array: arrayAt(fn.body, mid), line: fn.line, recursive: true });
      }
    }
  }
  return out;
}
