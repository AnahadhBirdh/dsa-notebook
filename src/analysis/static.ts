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

import type { Declarator, Expr, FunctionDecl, Program, Stmt } from '../playground/ast';
import { TYPE_BYTES } from '../playground/interpreter';
import { add, cxEqual, cxLeq, expOf, formatCx, logOf, mentions, minOf, minParts, mono, mul, ONE, power, raise, raiseLog, simplify, substitute, vars, type Cx, type Mono } from './cx';
import { sizeLetter } from './measure';
import { constant, constValue, divide, formatPoly, isConstant, magnitude, minus, normalize, plus, polyOf, scale, setMathPow, times, usesVar, variable, type Poly } from './poly';

export interface StaticResult {
  /** null: not analysable statically. */
  time: Cx | null;
  /** true: `break` / early `return` inside a loop → the time is an upper bound. */
  upper: boolean;
  space: Cx | null;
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
}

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
      yield* stmts(s.body);
      break;
    default:
      break;
  }
}

function stmtExprs(s: Stmt): Expr[] {
  switch (s.kind) {
    case 'decl':
      return s.decls.flatMap((d) => (d.init ? [d.init] : []));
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

/** `break` or `return` that can end THIS loop early (not inside a nested loop). */
function canStopEarly(body: Stmt): boolean {
  const walk = (s: Stmt): boolean => {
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
  const space = spaceOf(program, fn);
  setMathPow(!program.functions.some((f) => f.name === 'pow'));
  try {
    const { time, upper } = functionTime(program, fn, [], reasons);
    const letters = new Set(fn.params.map((p) => sizeLetter(p.name)));
    for (const m of time) for (const v of vars(m)) if (!letters.has(v) && !(minParts(v) ?? ['?']).every((x) => letters.has(x))) giveUp(fn.line, `the answer still depends on \`${v}\``);
    return { time, upper, space: space.cx, spaceFormula: space.formula, spaceBreakdown: space.breakdown, reasons, why: space.why };
  } catch (e) {
    if (e instanceof GiveUp) return { time: null, upper: false, space: space.cx, spaceFormula: space.formula, spaceBreakdown: space.breakdown, reasons, why: e.message };
    throw e;
  }
}

const recursionCache = new WeakMap<FunctionDecl, { time: Cx; depth: Cx; reasons: string[] } | { error: string }>();

function functionTime(program: Program, fn: FunctionDecl, callStack: string[], reasons: string[]): { time: Cx; upper: boolean } {
  if (callStack.includes(fn.name)) return giveUp(fn.line, `\`${fn.name}\` and another function call each other: not analysable statically`);
  const selfCalls = allExprs(fn.body).filter((e) => e.kind === 'call' && e.name === fn.name);
  if (selfCalls.length > 0) {
    const r = recursion(program, fn, callStack, reasons);
    return { time: r.time, upper: false };
  }
  const ctx = newCtx(program, fn, callStack, reasons, null);
  const time = stmtCost(fn.body, ctx);
  return { time: add(ONE, time), upper: ctx.upper };
}

function newCtx(program: Program, fn: FunctionDecl, callStack: string[], reasons: string[], self: string | null): Ctx {
  const env = new Map<string, Poly | null>();
  for (const p of fn.params) env.set(p.name, p.type === 'int' || p.type === 'll' ? variable(sizeLetter(p.name)) : null);
  return { program, fn, env, loops: [], reasons, upper: false, self, callStack: [...callStack, fn.name] };
}

function lookupIn(ctx: Ctx) {
  return (name: string): Poly | null => (ctx.env.has(name) ? (ctx.env.get(name) ?? null) : null);
}

function exprCost(e: Expr, ctx: Ctx, line: number): Cx {
  const costs: Cx[] = [ONE];
  for (const x of exprs(e)) {
    if (x.kind !== 'call') continue;
    if (x.name === ctx.self) continue; // counted by the recurrence
    const callee = ctx.program.functions.find((f) => f.name === x.name);
    if (!callee) continue; // print, sqrt, abs, min, max, pow: cost 1
    const sub = functionTime(ctx.program, callee, ctx.callStack, ctx.reasons);
    if (sub.upper) ctx.upper = true;
    let cost = sub.time;
    callee.params.forEach((p, k) => {
      const letter = sizeLetter(p.name);
      if (!mentions(cost, letter)) return;
      const arg = x.args[k];
      const poly = arg ? polyOf(arg, lookupIn(ctx)) : null;
      const size = poly ? magnitude(poly) : null;
      if (!poly) giveUp(line, `can't tell how big the input of \`${x.name}(…)\` is`);
      cost = substitute(cost, letter, size ?? ONE);
    });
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
      const parts: Cx[] = [];
      for (const d of s.decls) {
        if (d.init) {
          parts.push(exprCost(d.init, ctx, d.line));
          applyWrites(d.init, ctx);
        }
        ctx.env.set(d.name, d.init ? polyOf(d.init, lookupIn(ctx)) : null);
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
  }
}

function loopCost(s: Stmt & { kind: 'for' | 'while' | 'dowhile' }, ctx: Ctx): Cx {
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

  // 3. the bound(s)
  let dataStop = false;
  const bounds = parseCond(cond, v, lookup, line, () => {
    dataStop = true;
  });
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

  if (canStopEarly(s.body)) {
    ctx.upper = true;
    ctx.reasons.push(`Line ${line}: \`break\` / \`return\` can stop this loop early → the count below is an upper bound`);
  }
  if (dataStop) {
    ctx.upper = true;
    ctx.reasons.push(`Line ${line}: the condition also tests the array's values, which can stop this loop early → the count below is an upper bound (worst case)`);
  }

  // 4. the body, with the loop variable as a symbol
  const frame: LoopFrame = {
    v, kind: update.kind, top: chosen.top, topText: chosen.topText, fromConst: chosen.fromConst, count: chosen.count, line, node: s, amortized: [], envAtEntry: new Map(ctx.env),
  };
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

/** Self-calls on the most expensive path (sequence: add; if / else: the bigger branch). */
function worstSelfCalls(s: Stmt, name: string): number {
  const inExpr = (e: Expr) => [...exprs(e)].filter((x) => x.kind === 'call' && x.name === name).length;
  switch (s.kind) {
    case 'block':
      return s.body.reduce((sum, x) => sum + worstSelfCalls(x, name), 0);
    case 'if':
      return inExpr(s.cond) + Math.max(worstSelfCalls(s.then, name), s.else ? worstSelfCalls(s.else, name) : 0);
    default:
      return stmtExprs(s).reduce((sum, e) => sum + inExpr(e), 0);
  }
}

function hasBaseCase(fn: FunctionDecl): boolean {
  return [...stmts(fn.body)].some((s) => s.kind === 'if' && [s.then, ...(s.else ? [s.else] : [])].some((b) => [...stmts(b)].some((x) => x.kind === 'return') && worstSelfCalls(b, fn.name) === 0));
}

function recursion(program: Program, fn: FunctionDecl, callStack: string[], reasons: string[]): { time: Cx; depth: Cx } {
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

function solveRecursion(program: Program, fn: FunctionDecl, callStack: string[], reasons: string[]): { time: Cx; depth: Cx } {
  const line = fn.line;
  for (const s of stmts(fn.body)) {
    if ((s.kind === 'for' || s.kind === 'while' || s.kind === 'dowhile') && allExprs(s.body).concat(stmtExprs(s)).some((e) => e.kind === 'call' && e.name === fn.name)) {
      giveUp(s.line, `\`${fn.name}\` calls itself inside a loop: not analysable statically`);
    }
  }
  if (!hasBaseCase(fn)) giveUp(line, `\`${fn.name}\` has no base case that stops the recursion`);
  const calls = allExprs(fn.body).filter((e): e is Expr & { kind: 'call' } => e.kind === 'call' && e.name === fn.name);
  // which parameter shrinks, and how
  let sizeIndex = -1;
  let mode: 'dec' | 'div' | null = null;
  let amount = Infinity; // dec: smallest decrement; div: the divisor
  const shapes: string[] = [];
  for (const call of calls) {
    fn.params.forEach((p, k) => {
      const arg = call.args[k];
      if (!arg) return;
      if (arg.kind === 'var' && arg.name === p.name) return;
      const letter = sizeLetter(p.name);
      const poly = polyOf(arg, (n) => (n === p.name ? variable(letter) : null));
      if (!poly) giveUp(call.line, `can't tell how \`${p.name}\` changes in the call \`${fn.name}(…)\``);
      if (sizeIndex !== -1 && sizeIndex !== k) giveUp(call.line, 'more than one parameter changes in the recursive calls');
      sizeIndex = k;
      const diff = minus(poly as Poly, variable(letter));
      const ratio = divide(poly as Poly, variable(letter));
      if (isConstant(diff) && constValue(diff) < 0) {
        if (mode === 'div') giveUp(call.line, 'the calls shrink the input in different ways');
        mode = 'dec';
        amount = Math.min(amount, -constValue(diff));
        shapes.push(`${letter} − ${-constValue(diff)}`);
      } else if (ratio && isConstant(ratio) && constValue(ratio) > 0 && constValue(ratio) < 1) {
        if (mode === 'dec') giveUp(call.line, 'the calls shrink the input in different ways');
        const b = 1 / constValue(ratio);
        if (mode === 'div' && Math.abs(b - amount) > 1e-9) giveUp(call.line, 'the calls divide the input by different numbers');
        mode = 'div';
        amount = b;
        shapes.push(`${letter}/${b}`);
      } else giveUp(call.line, `the call \`${fn.name}(…)\` doesn't make the input smaller in a simple way`);
    });
  }
  if (sizeIndex === -1 || !mode) return giveUp(line, `the calls to \`${fn.name}\` don't make the input smaller`);
  const letter = sizeLetter((fn.params[sizeIndex] as { name: string }).name);
  const a = worstSelfCalls(fn.body, fn.name);
  // f(n): the work of one call without its recursive calls
  const ctx = newCtx(program, fn, callStack, reasons, fn.name);
  const f = add(ONE, stmtCost(fn.body, ctx));
  if (ctx.upper) giveUp(line, 'a loop inside the recursive function can stop early');
  for (const m of f) for (const v of vars(m)) if (v !== letter) giveUp(line, `the work of one call depends on \`${v}\``);
  const fText = formatCx(f).slice(2, -1);
  const call = [...new Set(shapes)].join(', ');
  let time: Cx;
  let depth: Cx;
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
    const p = Math.log(a) / Math.log(b); // Master theorem: compare f with N^(log_b a)
    const pRound = Math.round(p);
    if (Math.abs(p - pRound) > 1e-9) giveUp(line, `T(${letter}) = ${a}T(${letter}/${b}) + …: the exponent log${subscript(b)}${a} is not a whole number`);
    const fm = simplify(f)[0] as (typeof f)[number];
    const d = fm.pow[letter] ?? 0;
    const k = fm.log[letter] ?? 0;
    const critical = pRound === 0 ? ONE : power(letter, pRound);
    if (d < pRound - 1e-9) time = pRound === 0 ? ONE : critical;
    else if (Math.abs(d - pRound) < 1e-9) time = mul(critical, logOf(letter, k + 1));
    else time = f;
    if (pRound === 0 && d < 1e-9) time = logOf(letter, k + 1);
    reasons.push(`Line ${line}: \`${fn.name}\` calls itself ${a === 1 ? 'once' : `${a} times`} with ${call} → T(${letter}) = ${a === 1 ? '' : a}T(${letter}/${b}) + ${fText} → ${formatCx(time)} (Master theorem); the stack is log${subscript(b)}${letter} calls deep`);
  }
  return { time, depth };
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

function declBytes(type: Stmt & { kind: 'decl' }, d: Declarator, items: SpaceItem[], sizeOf: SizeOf, outputs: Set<string>): Poly {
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

/** Local variables named in a `return` (the function's output). */
function returnedNames(fn: FunctionDecl): Set<string> {
  const params = new Set(fn.params.map((p) => p.name));
  const out = new Set<string>();
  for (const s of stmts(fn.body)) {
    if (s.kind !== 'return' || !s.value) continue;
    for (const x of exprs(s.value)) if (x.kind === 'var' && !params.has(x.name)) out.add(x.name);
  }
  return out;
}

function spaceOf(program: Program, fn: FunctionDecl): { cx: Cx | null; formula: string | null; why: string | null; breakdown: SpaceBreakdown | null } {
  const items: SpaceItem[] = [];
  const params = new Set(fn.params.filter((p) => !p.dims).map((p) => p.name));
  const sizeOf: SizeOf = (e, line) => {
    const poly = polyOf(e, (n) => (params.has(n) ? variable(sizeLetter(n)) : null));
    if (!poly) giveUp(line, `can't tell the size of an array (\`${e.kind === 'var' ? e.name : 'its size'}\`)`);
    return poly as Poly;
  };
  const recursive = allExprs(fn.body).some((e) => e.kind === 'call' && e.name === fn.name);
  // recursion: every call's frame holds all its locals (the returned one too)
  const outputs = recursive ? new Set<string>() : returnedNames(fn);
  let localsPoly: Poly;
  try {
    localsPoly = peakBytes(fn.body, items, sizeOf, outputs);
  } catch (e) {
    if (e instanceof GiveUp) return { cx: null, formula: null, why: e.message, breakdown: null };
    throw e;
  }
  const localsCx = magnitude(localsPoly) ?? ONE;
  const arraysGrow = !isConstant(localsPoly);
  const locals = constValue(localsPoly);
  const auxItems = items.filter((x) => x.kind === 'aux');
  const uniqueAux = [...new Map(auxItems.map((x) => [`${x.name} ${x.bytes}`, x])).values()];
  const listed = uniqueAux.length
    ? `${uniqueAux.map((x) => `${x.name} ${x.bytes}`).join(' + ')}${uniqueAux.length > 1 || arraysGrow ? ` = ${bytesText(localsPoly)}` : ''}`
    : `0 B (no extra variables${outputs.size ? `; ${[...outputs].join(', ')} ${outputs.size > 1 ? 'are' : 'is'} the output` : ''})`;

  // total = input (parameters) + output + auxiliary (non-recursive code)
  const breakdown = (): SpaceBreakdown => {
    const sizeParam = fn.params.find((p) => !p.dims && (p.name === 'N' || p.name === 'n')) ?? fn.params.find((p) => !p.dims && (p.type === 'int' || p.type === 'll'));
    const inputItems: SpaceItem[] = [];
    let input: Poly | null = [];
    for (const p of fn.params) {
      if (!p.dims) {
        inputItems.push({ name: p.name, bytes: `${BYTES[p.type]} B`, kind: 'input' });
        input = input && plus(input, constant(BYTES[p.type]));
        continue;
      }
      if (!sizeParam) {
        input = null;
        continue;
      }
      let count = variable(sizeLetter(sizeParam.name));
      const second = p.dims[1];
      if (p.dims.length === 2) count = times(count, second && second.kind === 'num' ? constant(second.value) : variable(sizeLetter(sizeParam.name)));
      const bytes = scale(count, BYTES[p.type]);
      inputItems.push({ name: p.name, bytes: bytesText(bytes), kind: 'input' });
      input = input && plus(input, bytes);
    }
    const outputItems = items.filter((x) => x.kind === 'output');
    const output = constant(outputItems.reduce((sum, x) => sum + Number.parseInt(x.bytes, 10), 0));
    const total = input && !recursive ? plus(plus(input, output), localsPoly) : null;
    return {
      items: [...inputItems, ...outputItems, ...uniqueAux],
      aux: localsPoly,
      auxText: bytesText(localsPoly),
      total,
      totalText: total ? bytesText(total) : null,
      totalCx: total ? (magnitude(total) ?? ONE) : null,
    };
  };

  // calls to recursive helpers bring their stack
  const helpers = allExprs(fn.body).filter((e): e is Expr & { kind: 'call' } => e.kind === 'call' && e.name !== fn.name);
  const helperStacks: Cx[] = [];
  for (const h of helpers) {
    const callee = program.functions.find((f) => f.name === h.name);
    if (!callee || !allExprs(callee.body).some((e) => e.kind === 'call' && e.name === callee.name)) continue;
    try {
      const r = recursion(program, callee, [fn.name], []);
      helperStacks.push(r.depth);
    } catch (e) {
      if (e instanceof GiveUp) return { cx: null, formula: null, why: e.message, breakdown: null };
      throw e;
    }
  }
  if (!recursive) {
    const cx = add(arraysGrow ? localsCx : ONE, ...helperStacks);
    return { cx, formula: `${listed} → ${formatCx(cx)}`, why: null, breakdown: helperStacks.length ? null : breakdown() };
  }
  if (arraysGrow) return { cx: null, formula: null, why: `Line ${fn.line}: a recursive function that creates arrays: not analysable statically`, breakdown: null };
  try {
    const { depth } = recursion(program, fn, [], []);
    const frame = fn.params.reduce((sum, p) => sum + (p.dims ? 8 : BYTES[p.type]), 0) + locals;
    const depthText = formatCx(depth).slice(2, -1);
    return {
      cx: depth,
      formula: `${frame} B per call (${[...fn.params.map((p) => `${p.name} ${p.dims ? 8 : BYTES[p.type]} B`), ...uniqueAux.map((x) => `${x.name} ${x.bytes}`)].join(' + ')}) × ${depthText} calls on the stack = ${frame}·${depthText} B → ${formatCx(depth)}`,
      why: null,
      breakdown: null,
    };
  } catch (e) {
    if (e instanceof GiveUp) return { cx: null, formula: null, why: e.message, breakdown: null };
    throw e;
  }
}
