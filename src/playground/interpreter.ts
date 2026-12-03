// The playground's evaluator (docs/PLAYGROUND.md). It runs the syntax tree from parser.ts.
//
// Speed matters (an infinite loop must reach 10,000,000 iterations inside the 3-second limit), so
// the tree is first COMPILED into small JavaScript functions ("closures"): every variable gets a
// numbered slot, every expression knows its C++ type in advance, and running the code is just
// calling those functions. Nothing is ever passed to `eval`.
//
// Integers behave like real C++:
//   int        32-bit, wraps on overflow, with a warning ("Line 3: int overflow: 46341 * 46341 …")
//   long long  64-bit, with BigInt
//   / and %    truncate toward zero (-7 / 2 = -3, -7 % 2 = -1); dividing by 0 is an error
//
// It records: output, the return value, each loop's iteration count (by line; for nested loops the
// count per value of the outer loop's variable), the total work (loop-body runs + calls + the
// library cost model), the PEAK AUXILIARY MEMORY in bytes (docs/COMPLEXITY.md: int 4 B, long /
// long long 8 B, double 8 B, bool 1 B; each block's local variables while it runs, plus every
// recursive call's parameters on the stack; the entry function's parameters are the input, so they
// don't count) and, when asked, a trace of events for step-through (at most 2,000).

import type { Expr, FunctionDecl, Program, Stmt, TypeName } from './ast';
import { PlaygroundError, at, unsupported } from './errors';
import { formatValue, withCommas, type RuntimeType } from './format';
import { parseProgram } from './parser';

export const RUNAWAY_ITERATIONS = 10_000_000;

/** Bytes per variable, as in the mentor's notes ("int → 4B", "long z → 8B"). */
export const TYPE_BYTES: Record<TypeName, number> = { int: 4, ll: 8, double: 8, bool: 1, void: 0 };
export const MAX_DEPTH = 2000;
export const TRACE_CAP = 2000;
const OUTPUT_CAP = 100_000; // characters
// Formatted once: at 2,000 nested calls there is no stack left for toLocaleString.
const MAX_DEPTH_TEXT = withCommas(MAX_DEPTH);
const RUNAWAY_TEXT = withCommas(RUNAWAY_ITERATIONS);
const INT_MAX = 2147483647;
const INT_MIN = -2147483648;

// ---------- results ----------

export interface LoopRun {
  /** The outer loop variable's value during this run of the inner loop. */
  outer: string;
  count: number;
  /** The first values this loop's own variable took in this run (at most 6). */
  values: string[];
}

/** Runs of a nested loop that are kept (the playground's Iterations tab shows the first 10). */
const KEPT_RUNS = 16;

export interface LoopStat {
  line: number;
  /** The loop's first line, e.g. "for(int i=1; i<N; i=i*2)". */
  header: string;
  /** How many times its body ran in total. */
  total: number;
  /** Nested loops: the line of the loop around it, its variable, and the count per outer value (first 10). */
  parentLine: number | null;
  outerVar: string | null;
  /** This loop's own variable (i, j…). */
  ownVar: string | null;
  runs: LoopRun[];
  runCount: number;
}

export interface TraceVar {
  name: string;
  value: string;
}

export type TraceDetail =
  | { kind: 'declare'; name: string; value: string; initialized: boolean }
  | { kind: 'assign'; name: string; old: string; value: string }
  | { kind: 'condition'; context: 'loop' | 'if'; values: string | null; result: boolean }
  | { kind: 'print'; text: string }
  | { kind: 'call'; call: string }
  | { kind: 'return'; value: string | null; fn: string };

export interface TraceEvent {
  line: number;
  /** The code this event is about (an expression or a statement). */
  code: string;
  detail: TraceDetail;
  /** Every variable in scope, after this event. */
  vars: TraceVar[];
  /** All output so far. */
  output: string;
}

export interface FunctionInfo {
  name: string;
  returnType: TypeName;
  params: { name: string; type: TypeName }[];
  line: number;
}

export interface RunResult {
  ok: boolean;
  error: PlaygroundError | null;
  output: string;
  outputCut: boolean;
  /** "fun(10)" */
  entryCall: string | null;
  returnType: TypeName | null;
  returnValue: string | null;
  loops: LoopStat[];
  /** Loop-body runs + function calls + library calls (cost model). */
  work: number;
  calls: number;
  /** The largest amount of auxiliary memory in use at one moment, in bytes. */
  peakBytes: number;
  warnings: string[];
  trace: TraceEvent[] | null;
  traceCut: boolean;
}

export interface RunOptions {
  /** The function to run (default: the first one that isn't main; else main). */
  entry?: string;
  /** Parameter values by name (default N = 10, M = 5, others 0). */
  args?: Record<string, number | string | bigint>;
  trace?: boolean;
  /** Stop with a "limit" error after this much work (used by the complexity estimator). */
  maxWork?: number;
  /** Loop iterations before an "infinite loop" stop (default 10,000,000; lesson diagrams use less). */
  runawayAt?: number;
}

export function listFunctions(program: Program): FunctionInfo[] {
  return program.functions.map((f) => ({ name: f.name, returnType: f.returnType, params: f.params.map((p) => ({ ...p })), line: f.line }));
}

export function defaultEntry(program: Program): string | null {
  return program.functions.find((f) => f.name !== 'main')?.name ?? program.functions[0]?.name ?? null;
}

export function defaultArg(name: string): number {
  return name === 'N' ? 10 : name === 'M' ? 5 : 0;
}

// ---------- runtime state (one run at a time) ----------

const NORMAL = 0;
const BREAK = 1;
const CONTINUE = 2;
const RETURN = 3;
type Signal = 0 | 1 | 2 | 3;

interface LoopInfo extends LoopStat {
  id: number;
}

interface Runtime {
  out: string[];
  outLen: number;
  outputCut: boolean;
  warnings: string[];
  warned: Set<string>;
  loopIters: number[];
  totalIters: number;
  calls: number;
  depth: number;
  maxWork: number;
  globals: unknown[];
  ret: unknown;
  trace: TraceEvent[] | null;
  traceCut: boolean;
  lastCallLine: number;
  maxDepth: number;
  /** Auxiliary bytes in use now, and the most at any moment. */
  mem: number;
  peakMem: number;
  /** Work added by library calls (cost model: sqrt, abs, min, max, pow cost 1). */
  libWork: number;
  runawayAt: number;
}

let RT: Runtime;

type Env = unknown[];
type Ty = RuntimeType | 'void' | 'str' | 'stream' | 'endl';

interface CExpr {
  ty: Ty;
  ev: (env: Env) => unknown;
  /** No side effects: safe to evaluate again for the trace's "4 < 10". */
  pure: boolean;
  node: Expr;
}

interface VarInfo {
  name: string;
  type: RuntimeType;
  slot: number;
  global: boolean;
}

class Scope {
  readonly vars = new Map<string, VarInfo>();
  readonly order: VarInfo[] = [];
  constructor(readonly parent: Scope | null) {}

  lookup(name: string): VarInfo | undefined {
    return this.vars.get(name) ?? this.parent?.lookup(name);
  }

  /** Everything visible here, outer scopes first, inner names hiding outer ones. */
  visible(): VarInfo[] {
    const outer = this.parent ? this.parent.visible() : [];
    const mine = new Set(this.order.map((v) => v.name));
    return [...outer.filter((v) => !mine.has(v.name)), ...this.order];
  }
}

interface FnCtx {
  name: string;
  returnType: TypeName;
  nSlots: number;
}

interface CompiledFn {
  decl: FunctionDecl;
  nSlots: number;
  paramSlots: number[];
  /** The parameters' bytes: on the stack for every call except the first (the input). */
  paramBytes: number;
  body: (env: Env) => Signal;
}

// ---------- helpers ----------

const BUILTINS = new Set(['print', 'sqrt', 'abs', 'min', 'max', 'pow']);
const STD_UNSUPPORTED = new Set([
  'sort', 'swap', 'reverse', 'log', 'log2', 'log10', 'floor', 'ceil', 'round', 'exp', 'gcd', '__gcd', 'memset', 'strlen',
  'printf', 'scanf', 'to_string', 'rand', 'srand', 'time', 'fabs', 'cbrt', 'getline', 'puts',
]);

const numeric = (t: Ty): t is RuntimeType => t === 'int' || t === 'll' || t === 'double' || t === 'bool';

function common(a: RuntimeType, b: RuntimeType): RuntimeType {
  if (a === 'double' || b === 'double') return 'double';
  if (a === 'll' || b === 'll') return 'll';
  return 'int';
}

function warn(text: string): void {
  if (RT.warned.has(text) || RT.warnings.length >= 20) return;
  RT.warned.add(text);
  RT.warnings.push(text);
}

function intOverflow(line: number, a: unknown, op: string, b: unknown): void {
  warn(at(line, null, `int overflow: ${String(a)} ${op} ${String(b)} doesn't fit in int. Use long long.`));
}

function llWrap(line: number, a: unknown, op: string, b: unknown, r: bigint): bigint {
  const w = BigInt.asIntN(64, r);
  if (w !== r) warn(at(line, null, `long long overflow: ${String(a)} ${op} ${String(b)} doesn't fit in long long.`));
  return w;
}

/** Converts a value of type `from` to type `to` (assignment, parameters, return, casts). */
function converter(from: RuntimeType, to: RuntimeType, line: number): (v: unknown) => unknown {
  if (from === to) return (v) => v;
  switch (to) {
    case 'bool':
      return from === 'll' ? (v) => (v as bigint) !== 0n : (v) => (v as number) !== 0;
    case 'int':
      if (from === 'bool') return (v) => (v ? 1 : 0);
      if (from === 'll')
        return (v) => {
          const w = Number(BigInt.asIntN(32, v as bigint));
          if (BigInt(w) !== v) warn(at(line, null, `int overflow: ${String(v)} doesn't fit in int. Use long long.`));
          return w;
        };
      return (v) => {
        const x = v as number;
        if (!Number.isFinite(x)) throw new PlaygroundError('runtime', at(line, null, `${formatValue(x, 'double')} can't be turned into a whole number`), line);
        const t = Math.trunc(x);
        if (t > INT_MAX || t < INT_MIN) warn(at(line, null, `int overflow: ${formatValue(x, 'double')} doesn't fit in int. Use long long.`));
        return t | 0;
      };
    case 'll':
      if (from === 'bool') return (v) => (v ? 1n : 0n);
      if (from === 'int') return (v) => BigInt(v as number);
      return (v) => {
        const x = v as number;
        if (!Number.isFinite(x)) throw new PlaygroundError('runtime', at(line, null, `${formatValue(x, 'double')} can't be turned into a whole number`), line);
        return BigInt.asIntN(64, BigInt(Math.trunc(x)));
      };
    case 'double':
      if (from === 'bool') return (v) => (v ? 1 : 0);
      if (from === 'll') return (v) => Number(v as bigint);
      return (v) => v;
  }
}

const truthy = (ty: Ty): ((v: unknown) => boolean) =>
  ty === 'll' ? (v) => (v as bigint) !== 0n : ty === 'bool' ? (v) => v as boolean : (v) => (v as number) !== 0;

function appendOutput(text: string): void {
  if (RT.outputCut) return;
  if (RT.outLen + text.length > OUTPUT_CAP) {
    RT.out.push(text.slice(0, OUTPUT_CAP - RT.outLen));
    RT.outLen = OUTPUT_CAP;
    RT.outputCut = true;
    return;
  }
  RT.out.push(text);
  RT.outLen += text.length;
}

// ---------- the compiler ----------

class Compiler {
  readonly loops: LoopInfo[] = [];
  readonly fns = new Map<string, CompiledFn>();
  private fn: FnCtx | null = null;
  private loopStack: { info: LoopInfo; variable: VarInfo | null }[] = [];
  private globalSlots = 0;
  readonly globalScope = new Scope(null);

  constructor(private readonly program: Program) {}

  private text(node: { start: number; end: number }): string {
    return this.program.source.slice(node.start, node.end).replace(/\s+/g, ' ').trim();
  }

  private error(kind: 'name' | 'type' | 'syntax', line: number, message: string): PlaygroundError {
    return new PlaygroundError(kind, at(line, null, message), line);
  }

  // ----- variables -----

  private declare(scope: Scope, name: string, type: TypeName, line: number): VarInfo {
    if (type === 'void') throw this.error('type', line, 'a variable cannot be void');
    if (scope.vars.has(name)) throw this.error('name', line, `\`${name}\` is declared twice here`);
    const global = this.fn === null;
    const info: VarInfo = { name, type, slot: global ? this.globalSlots++ : (this.fn as FnCtx).nSlots++, global };
    scope.vars.set(name, info);
    scope.order.push(info);
    return info;
  }

  private reader(v: VarInfo): (env: Env) => unknown {
    const slot = v.slot;
    return v.global ? () => RT.globals[slot] : (env) => env[slot];
  }

  private writer(v: VarInfo): (env: Env, value: unknown) => void {
    const slot = v.slot;
    return v.global
      ? (_env, value) => {
          RT.globals[slot] = value;
        }
      : (env, value) => {
          env[slot] = value;
        };
  }

  /** A trace snapshot of the variables visible in `scope`. */
  private snapshot(scope: Scope): (env: Env) => TraceVar[] {
    const visible = scope.visible();
    const reads = visible.map((v) => ({ name: v.name, type: v.type, read: this.reader(v) }));
    return (env) =>
      reads.map((r) => {
        const value = r.read(env);
        return { name: r.name, value: value === undefined ? '—' : formatValue(value, r.type) };
      });
  }

  private record(line: number, code: string, snap: (env: Env) => TraceVar[], env: Env, detail: TraceDetail): void {
    const trace = RT.trace;
    if (!trace) return;
    if (trace.length >= TRACE_CAP) {
      RT.traceCut = true;
      return;
    }
    trace.push({ line, code, detail, vars: snap(env), output: RT.out.join('') });
  }

  // ----- program -----

  compileProgram(): { top: (env: Env) => void; globalsCount: () => number } {
    // A function the student writes may reuse a built-in name (like pow): theirs wins (call() checks it first).
    // Signatures first, so functions can call each other (and themselves) in any order.
    for (const f of this.program.functions) {
      const paramBytes = f.params.reduce((sum, p) => sum + TYPE_BYTES[p.type], 0);
      this.fns.set(f.name, { decl: f, nSlots: 0, paramSlots: [], paramBytes, body: () => NORMAL });
    }
    const top = this.program.topLevel.map((s) => this.stmt(s, this.globalScope));
    for (const f of this.program.functions) this.compileFunction(f);
    return {
      top: (env) => {
        for (const s of top) {
          const sig = s(env);
          if (sig !== NORMAL) break;
        }
      },
      globalsCount: () => this.globalSlots,
    };
  }

  private compileFunction(f: FunctionDecl): void {
    const ctx: FnCtx = { name: f.name, returnType: f.returnType, nSlots: 0 };
    const saved = this.fn;
    this.fn = ctx;
    const scope = new Scope(this.globalScope);
    const paramSlots = f.params.map((p) => this.declare(scope, p.name, p.type, f.line).slot);
    const body = this.block(f.body, scope);
    this.fn = saved;
    const compiled = this.fns.get(f.name) as CompiledFn;
    compiled.nSlots = ctx.nSlots;
    compiled.paramSlots = paramSlots;
    compiled.body = body;
  }

  // ----- statements -----

  private block(b: Stmt & { kind: 'block' }, parent: Scope): (env: Env) => Signal {
    const scope = new Scope(parent);
    const parts = b.body.map((s) => this.stmt(s, scope));
    const run =
      parts.length === 1
        ? (parts[0] as (env: Env) => Signal)
        : (env: Env): Signal => {
            for (let k = 0; k < parts.length; k++) {
              const sig = (parts[k] as (env: Env) => Signal)(env);
              if (sig !== NORMAL) return sig;
            }
            return NORMAL;
          };
    return withMemory(this.fn === null ? 0 : scopeBytes(scope), run);
  }

  /** A statement used as a loop / if body gets its own scope. */
  private body(s: Stmt, scope: Scope): (env: Env) => Signal {
    return s.kind === 'block' ? this.block(s, scope) : this.stmt(s, new Scope(scope));
  }

  private stmt(s: Stmt, scope: Scope): (env: Env) => Signal {
    switch (s.kind) {
      case 'empty':
        return () => NORMAL;
      case 'block':
        return this.block(s, scope);
      case 'decl':
        return this.decl(s, scope);
      case 'expr': {
        const e = this.expr(s.expr, scope);
        const ev = e.ev;
        const snap = this.snapshot(scope);
        const line = s.line;
        const code = this.text(s.expr);
        const printing = e.ty === 'stream' || (s.expr.kind === 'call' && s.expr.name === 'print');
        if (!printing) {
          return (env) => {
            ev(env);
            return NORMAL;
          };
        }
        return (env) => {
          const before = RT.outLen;
          const piecesBefore = RT.out.length;
          ev(env);
          if (RT.trace && RT.outLen > before) {
            this.record(line, code, snap, env, { kind: 'print', text: RT.out.slice(piecesBefore).join('').replace(/\n$/, '') });
          }
          return NORMAL;
        };
      }
      case 'if': {
        const cond = this.condition(s.cond, scope);
        const then = this.body(s.then, scope);
        const otherwise = s.else ? this.body(s.else, scope) : null;
        const traced = this.traceCondition(s.cond, scope, 'if');
        return (env) => {
          const c = cond(env);
          if (RT.trace) traced(env, c);
          if (c) return then(env);
          return otherwise ? otherwise(env) : NORMAL;
        };
      }
      case 'for':
      case 'while':
      case 'dowhile':
        return this.loop(s, scope);
      case 'break':
        if (this.loopStack.length === 0) throw this.error('syntax', s.line, '`break` can only be used inside a loop');
        return () => BREAK;
      case 'continue':
        if (this.loopStack.length === 0) throw this.error('syntax', s.line, '`continue` can only be used inside a loop');
        return () => CONTINUE;
      case 'return':
        return this.returnStmt(s, scope);
    }
  }

  private decl(s: Stmt & { kind: 'decl' }, scope: Scope): (env: Env) => Signal {
    const parts = s.decls.map((d) => {
      const init = d.init ? this.expr(d.init, scope) : null;
      if (init && !numeric(init.ty)) throw this.badValue(init, d.line);
      // declare AFTER compiling the initializer: `int x = x;` refers to an outer x
      const info = this.declare(scope, d.name, s.type, d.line);
      const write = this.writer(info);
      const convert = init ? converter(init.ty as RuntimeType, info.type, d.line) : null;
      const zero = info.type === 'll' ? 0n : info.type === 'bool' ? false : 0;
      const ev = init?.ev;
      const snap = this.snapshot(scope);
      const line = d.line;
      const code = this.text(d);
      const type = info.type;
      return (env: Env) => {
        const value = ev && convert ? convert(ev(env)) : zero;
        write(env, value);
        if (RT.trace) this.record(line, code, snap, env, { kind: 'declare', name: d.name, value: formatValue(value, type), initialized: ev !== undefined });
      };
    });
    return (env) => {
      for (const p of parts) p(env);
      return NORMAL;
    };
  }

  private returnStmt(s: Stmt & { kind: 'return' }, scope: Scope): (env: Env) => Signal {
    const fn = this.fn;
    if (!fn) throw this.error('syntax', s.line, '`return` can only be used inside a function');
    const snap = this.snapshot(scope);
    if (!s.value) {
      if (fn.returnType !== 'void') throw this.error('type', s.line, `\`${fn.name}\` must return a value (it returns ${typeName(fn.returnType)})`);
      return (env) => {
        RT.ret = undefined;
        if (RT.trace) this.record(s.line, 'return', snap, env, { kind: 'return', value: null, fn: fn.name });
        return RETURN;
      };
    }
    if (fn.returnType === 'void') throw this.error('type', s.line, `\`${fn.name}\` is void, so it can't return a value`);
    const e = this.expr(s.value, scope);
    if (!numeric(e.ty)) throw this.badValue(e, s.line);
    const convert = converter(e.ty, fn.returnType, s.line);
    const ev = e.ev;
    const type = fn.returnType;
    const code = this.text(s);
    return (env) => {
      RT.ret = convert(ev(env));
      if (RT.trace) this.record(s.line, code, snap, env, { kind: 'return', value: formatValue(RT.ret, type), fn: fn.name });
      return RETURN;
    };
  }

  private condition(e: Expr, scope: Scope): (env: Env) => boolean {
    const c = this.expr(e, scope);
    if (!numeric(c.ty)) throw this.badValue(c, e.line);
    const t = truthy(c.ty);
    const ev = c.ev;
    return (env) => t(ev(env));
  }

  /** For the trace: "i < N" → "4 < 10"; "N % i == 0" → "10 % 3 = 1". */
  private traceCondition(e: Expr, scope: Scope, context: 'loop' | 'if'): (env: Env, result: boolean) => void {
    const snap = this.snapshot(scope);
    const code = this.text(e);
    const values = this.valuesText(e, scope);
    return (env, result) => this.record(e.line, code, snap, env, { kind: 'condition', context, values: values ? values(env) : null, result });
  }

  private valuesText(e: Expr, scope: Scope): ((env: Env) => string) | null {
    if (e.kind !== 'binary' || !['<', '<=', '>', '>=', '==', '!='].includes(e.op)) return null;
    const left = this.expr(e.left, scope);
    const right = this.expr(e.right, scope);
    if (!left.pure || !right.pure || !numeric(left.ty) || !numeric(right.ty)) return null;
    const show = (c: CExpr) => (env: Env) => formatValue(c.ev(env), c.ty as RuntimeType);
    const l = show(left);
    const r = show(right);
    if (e.left.kind === 'binary' && ['+', '-', '*', '/', '%'].includes(e.left.op)) {
      const a = this.expr(e.left.left, scope);
      const b = this.expr(e.left.right, scope);
      if (a.pure && b.pure && numeric(a.ty) && numeric(b.ty)) {
        const sa = show(a);
        const sb = show(b);
        const op = e.left.op;
        const literal = e.right.kind === 'num';
        return (env) => `${sa(env)} ${op} ${sb(env)} = ${l(env)}${literal ? '' : `, ${l(env)} ${e.op} ${r(env)}`}`;
      }
    }
    return (env) => `${l(env)} ${e.op} ${r(env)}`;
  }

  private loop(s: Stmt & { kind: 'for' | 'while' | 'dowhile' }, outerScope: Scope): (env: Env) => Signal {
    const scope = new Scope(outerScope);
    const init = s.kind === 'for' && s.init ? this.stmt(s.init, scope) : null;
    const info: LoopInfo = {
      id: this.loops.length, line: s.line, header: s.header.replace(/\s+/g, ' ').replace(/\( /g, '(').trim(), total: 0,
      parentLine: this.loopStack.at(-1)?.info.line ?? null, outerVar: null, ownVar: null, runs: [], runCount: 0,
    };
    this.loops.push(info);
    // The loop's own variable: declared or assigned in the for, else the first variable in the test.
    const variable = this.loopVariable(s, scope);
    const parent = this.loopStack.at(-1) ?? null;
    info.outerVar = parent?.variable?.name ?? null;
    info.ownVar = variable?.name ?? null;
    const readParent = parent?.variable ? this.reader(parent.variable) : null;
    const parentType = parent?.variable?.type ?? 'int';

    this.loopStack.push({ info, variable });
    const cond = s.kind === 'for' ? (s.cond ? this.condition(s.cond, scope) : null) : this.condition(s.cond, scope);
    const condExpr = s.kind === 'for' ? s.cond : s.cond;
    const traced = condExpr ? this.traceCondition(condExpr, scope, 'loop') : null;
    const update = s.kind === 'for' && s.update ? this.expr(s.update, scope).ev : null;
    const body = this.body(s.body, scope);
    this.loopStack.pop();

    const id = info.id;
    const busiestLine = () => {
      let best = info;
      for (const l of this.loops) if ((RT.loopIters[l.id] ?? 0) > (RT.loopIters[best.id] ?? 0)) best = l;
      return best.line;
    };
    const tick = () => {
      RT.loopIters[id] = (RT.loopIters[id] ?? 0) + 1;
      if (++RT.totalIters > RT.runawayAt) {
        const line = busiestLine();
        throw new PlaygroundError(
          'runaway',
          `Stopped after ${RT.runawayAt === RUNAWAY_ITERATIONS ? RUNAWAY_TEXT : withCommas(RT.runawayAt)} loop iterations: this looks like an infinite loop. Check how the loop variable changes (Line ${line}).`,
          line,
        );
      }
      if (RT.totalIters + RT.calls + RT.libWork > RT.maxWork) throw new PlaygroundError('limit', 'Stopped: too much work for this measurement.', s.line);
    };
    const readOwn = variable ? this.reader(variable) : null;
    const ownType = variable?.type ?? 'int';
    const recordRun = (env: Env, startCount: number, values: string[]) => {
      if (!readParent) return;
      info.runCount++;
      if (info.runs.length < KEPT_RUNS) info.runs.push({ outer: formatValue(readParent(env), parentType), count: (RT.loopIters[id] ?? 0) - startCount, values });
    };
    const isDo = s.kind === 'dowhile';
    const bytes = this.fn === null ? 0 : scopeBytes(scope); // the for's own variables (int i)

    return withMemory(bytes, (env) => {
      if (init) init(env);
      const startCount = RT.loopIters[id] ?? 0;
      const values: string[] = [];
      let first = true;
      for (;;) {
        if (cond && !(isDo && first)) {
          const c = cond(env);
          if (traced && RT.trace) traced(env, c);
          if (!c) break;
        }
        first = false;
        if (readParent && readOwn && values.length < 6) values.push(formatValue(readOwn(env), ownType));
        tick();
        const sig = body(env);
        if (sig === BREAK) break;
        if (sig === RETURN) {
          recordRun(env, startCount, values);
          return RETURN;
        }
        if (update) update(env);
      }
      recordRun(env, startCount, values);
      return NORMAL;
    });
  }

  private loopVariable(s: Stmt & { kind: 'for' | 'while' | 'dowhile' }, scope: Scope): VarInfo | null {
    if (s.kind === 'for' && s.init) {
      if (s.init.kind === 'decl' && s.init.decls[0]) return scope.lookup(s.init.decls[0].name) ?? null;
      if (s.init.kind === 'expr' && s.init.expr.kind === 'assign' && s.init.expr.target.kind === 'var') return scope.lookup(s.init.expr.target.name) ?? null;
    }
    const cond = s.kind === 'for' ? s.cond : s.cond;
    const first = cond ? firstVar(cond) : null;
    return first ? (scope.lookup(first) ?? null) : null;
  }

  // ----- expressions -----

  private badValue(e: CExpr, line: number): PlaygroundError {
    if (e.ty === 'str' || e.ty === 'endl') return unsupported('strings (text can only be printed)', line);
    if (e.ty === 'void') return this.error('type', line, `\`${this.text(e.node)}\` doesn't give a value (it is void)`);
    return this.error('type', line, `\`${this.text(e.node)}\` can't be used as a value`);
  }

  private num(e: CExpr): RuntimeType {
    if (!numeric(e.ty)) throw this.badValue(e, e.node.line);
    return e.ty;
  }

  expr(e: Expr, scope: Scope): CExpr {
    switch (e.kind) {
      case 'num': {
        if (e.isFloat) return { ty: 'double', ev: () => e.value, pure: true, node: e };
        const big = BigInt(e.raw);
        if (e.long || big > BigInt(INT_MAX)) {
          if (big > 9223372036854775807n) throw this.error('type', e.line, `${e.raw} is too big even for long long`);
          return { ty: 'll', ev: () => big, pure: true, node: e };
        }
        const v = e.value;
        return { ty: 'int', ev: () => v, pure: true, node: e };
      }
      case 'bool': {
        const v = e.value;
        return { ty: 'bool', ev: () => v, pure: true, node: e };
      }
      case 'str': {
        const v = e.value;
        return { ty: 'str', ev: () => v, pure: true, node: e };
      }
      case 'var': {
        if (e.name === 'cout') return { ty: 'stream', ev: () => 0, pure: false, node: e };
        if (e.name === 'endl') return { ty: 'endl', ev: () => '\n', pure: true, node: e };
        if (e.name === 'cin') throw unsupported('input (cin)', e.line);
        const v = scope.lookup(e.name);
        if (!v) {
          if (this.fns.has(e.name) || BUILTINS.has(e.name)) throw this.error('syntax', e.line, `\`${e.name}\` is a function: call it with ( )`);
          throw this.error('name', e.line, `\`${e.name}\` is used but never declared`);
        }
        return { ty: v.type, ev: this.reader(v), pure: true, node: e };
      }
      case 'unary':
        return this.unary(e, scope);
      case 'incdec':
        return this.incdec(e, scope);
      case 'binary':
        return this.binary(e, scope);
      case 'logical': {
        const l = this.expr(e.left, scope);
        const r = this.expr(e.right, scope);
        const lt = truthy(this.num(l));
        const rt = truthy(this.num(r));
        const le = l.ev;
        const re = r.ev;
        const ev = e.op === '&&' ? (env: Env) => lt(le(env)) && rt(re(env)) : (env: Env) => lt(le(env)) || rt(re(env));
        return { ty: 'bool', ev, pure: l.pure && r.pure, node: e };
      }
      case 'ternary': {
        const c = this.expr(e.cond, scope);
        const t = this.expr(e.then, scope);
        const f = this.expr(e.else, scope);
        const ct = truthy(this.num(c));
        const ty = common(this.num(t), this.num(f));
        const tc = converter(t.ty as RuntimeType, ty, e.line);
        const fc = converter(f.ty as RuntimeType, ty, e.line);
        const ce = c.ev;
        const te = t.ev;
        const fe = f.ev;
        return { ty, ev: (env) => (ct(ce(env)) ? tc(te(env)) : fc(fe(env))), pure: c.pure && t.pure && f.pure, node: e };
      }
      case 'cast': {
        const a = this.expr(e.arg, scope);
        const convert = converter(this.num(a), e.to as RuntimeType, e.line);
        const ae = a.ev;
        return { ty: e.to as RuntimeType, ev: (env) => convert(ae(env)), pure: a.pure, node: e };
      }
      case 'assign':
        return this.assign(e, scope);
      case 'call':
        return this.call(e, scope);
    }
  }

  private unary(e: Expr & { kind: 'unary' }, scope: Scope): CExpr {
    const a = this.expr(e.arg, scope);
    const ty = this.num(a);
    const ae = a.ev;
    if (e.op === '!') {
      const t = truthy(ty);
      return { ty: 'bool', ev: (env) => !t(ae(env)), pure: a.pure, node: e };
    }
    const promoted = ty === 'bool' ? 'int' : ty;
    const up = converter(ty, promoted, e.line);
    if (e.op === '+') return { ty: promoted, ev: (env) => up(ae(env)), pure: a.pure, node: e };
    const line = e.line;
    switch (promoted) {
      case 'int':
        return {
          ty: 'int',
          ev: (env) => {
            const v = up(ae(env)) as number;
            if (v === INT_MIN) intOverflow(line, '-', '', v);
            return -v | 0;
          },
          pure: a.pure,
          node: e,
        };
      case 'll':
        return { ty: 'll', ev: (env) => llWrap(line, '-', '', ae(env), -(ae(env) as bigint)), pure: a.pure, node: e };
      default:
        return { ty: 'double', ev: (env) => -(ae(env) as number), pure: a.pure, node: e };
    }
  }

  /** The arithmetic of one operator on two values of type `ty` (already converted). */
  private arith(op: string, ty: RuntimeType, line: number): (a: unknown, b: unknown) => unknown {
    const zero = () => new PlaygroundError('runtime', at(line, null, op === '%' ? 'division by zero (% 0)' : 'division by zero'), line);
    if (ty === 'int' || ty === 'bool') {
      switch (op) {
        case '+':
          return (a, b) => {
            const r = (a as number) + (b as number);
            if (r > INT_MAX || r < INT_MIN) intOverflow(line, a, '+', b);
            return r | 0;
          };
        case '-':
          return (a, b) => {
            const r = (a as number) - (b as number);
            if (r > INT_MAX || r < INT_MIN) intOverflow(line, a, '-', b);
            return r | 0;
          };
        case '*':
          return (a, b) => {
            const w = Math.imul(a as number, b as number);
            if (w !== (a as number) * (b as number)) intOverflow(line, a, '*', b);
            return w;
          };
        case '/':
          return (a, b) => {
            if (b === 0) throw zero();
            const q = Math.trunc((a as number) / (b as number));
            if (q > INT_MAX) intOverflow(line, a, '/', b);
            return q | 0;
          };
        case '%':
          return (a, b) => {
            if (b === 0) throw zero();
            return ((a as number) % (b as number)) | 0;
          };
      }
    }
    if (ty === 'll') {
      switch (op) {
        case '+':
          return (a, b) => llWrap(line, a, '+', b, (a as bigint) + (b as bigint));
        case '-':
          return (a, b) => llWrap(line, a, '-', b, (a as bigint) - (b as bigint));
        case '*':
          return (a, b) => llWrap(line, a, '*', b, (a as bigint) * (b as bigint));
        case '/':
          return (a, b) => {
            if (b === 0n) throw zero();
            return llWrap(line, a, '/', b, (a as bigint) / (b as bigint));
          };
        case '%':
          return (a, b) => {
            if (b === 0n) throw zero();
            return (a as bigint) % (b as bigint);
          };
      }
    }
    switch (op) {
      case '+':
        return (a, b) => (a as number) + (b as number);
      case '-':
        return (a, b) => (a as number) - (b as number);
      case '*':
        return (a, b) => (a as number) * (b as number);
      case '/':
        return (a, b) => (a as number) / (b as number);
    }
    throw this.error('type', line, `${op} needs whole numbers`);
  }

  private binary(e: Expr & { kind: 'binary' }, scope: Scope): CExpr {
    const l = this.expr(e.left, scope);
    // cout << value << …
    if (e.op === '<<' && l.ty === 'stream') {
      const r = this.expr(e.right, scope);
      const le = l.ev;
      const re = r.ev;
      if (r.ty === 'str' || r.ty === 'endl') {
        return { ty: 'stream', ev: (env) => (le(env), appendOutput(re(env) as string), 0), pure: false, node: e };
      }
      const rty = this.num(r);
      return { ty: 'stream', ev: (env) => (le(env), RT.outputCut ? 0 : (appendOutput(formatValue(re(env), rty)), 0)), pure: false, node: e };
    }
    if (e.op === '<<' || e.op === '>>') {
      if (e.left.kind === 'var' && e.left.name === 'cin') throw unsupported('input (cin)', e.line);
      throw unsupported('bit shifts (<< and >>) outside cout', e.line);
    }
    const r = this.expr(e.right, scope);
    const lt = this.num(l);
    const rt = this.num(r);
    let ty = common(lt, rt);
    if (ty === 'int' && (lt === 'bool' || rt === 'bool')) ty = 'int';
    if (e.op === '%' && ty === 'double') throw this.error('type', e.line, '% needs whole numbers');
    const lc = converter(lt, ty, e.line);
    const rc = converter(rt, ty, e.line);
    const le = l.ev;
    const re = r.ev;
    const pure = l.pure && r.pure;
    if (['<', '<=', '>', '>=', '==', '!='].includes(e.op)) {
      const cmp = compareFn(e.op);
      return { ty: 'bool', ev: (env) => cmp(lc(le(env)), rc(re(env))), pure, node: e };
    }
    const f = this.arith(e.op, ty, e.line);
    // the common case int ⊕ int needs no conversion
    if (lt === ty && rt === ty) return { ty, ev: (env) => f(le(env), re(env)), pure, node: e };
    return { ty, ev: (env) => f(lc(le(env)), rc(re(env))), pure, node: e };
  }

  private target(e: Expr, scope: Scope): VarInfo {
    if (e.kind !== 'var') throw this.error('syntax', e.line, `you can only change a variable, not \`${this.text(e)}\``);
    const v = scope.lookup(e.name);
    if (!v) throw this.error('name', e.line, `\`${e.name}\` is used but never declared`);
    return v;
  }

  private assign(e: Expr & { kind: 'assign' }, scope: Scope): CExpr {
    const v = this.target(e.target, scope);
    const value = this.expr(e.value, scope);
    const vt = this.num(value);
    const read = this.reader(v);
    const write = this.writer(v);
    const snap = this.snapshot(scope);
    const code = this.text(e);
    const line = e.line;
    const type = v.type;
    let compute: (env: Env) => unknown;
    if (e.op === '=') {
      const convert = converter(vt, type, line);
      const ve = value.ev;
      compute = (env) => convert(ve(env));
    } else {
      const op = e.op.slice(0, 1);
      let ty = common(type, vt);
      if (op === '%' && ty === 'double') throw this.error('type', line, '% needs whole numbers');
      if (ty === 'bool') ty = 'int';
      const f = this.arith(op, ty, line);
      const lc = converter(type, ty, line);
      const rc = converter(vt, ty, line);
      const back = converter(ty, type, line);
      const ve = value.ev;
      compute = (env) => back(f(lc(read(env)), rc(ve(env))));
    }
    return {
      ty: type,
      ev: (env) => {
        const old = RT.trace ? read(env) : undefined;
        const next = compute(env);
        write(env, next);
        if (RT.trace) this.record(line, code, snap, env, { kind: 'assign', name: v.name, old: old === undefined ? '—' : formatValue(old, type), value: formatValue(next, type) });
        return next;
      },
      pure: false,
      node: e,
    };
  }

  private incdec(e: Expr & { kind: 'incdec' }, scope: Scope): CExpr {
    const v = this.target(e.target, scope);
    const read = this.reader(v);
    const write = this.writer(v);
    const type = v.type;
    const line = e.line;
    const snap = this.snapshot(scope);
    const code = this.text(e);
    const delta = e.op === '++' ? 1 : -1;
    let step: (x: unknown) => unknown;
    switch (type) {
      case 'int':
        step = (x) => {
          const r = (x as number) + delta;
          if (r > INT_MAX || r < INT_MIN) intOverflow(line, x, e.op === '++' ? '+' : '-', 1);
          return r | 0;
        };
        break;
      case 'll':
        step = (x) => llWrap(line, x, e.op === '++' ? '+' : '-', 1, (x as bigint) + BigInt(delta));
        break;
      case 'double':
        step = (x) => (x as number) + delta;
        break;
      case 'bool':
        throw this.error('type', line, `${e.op} can't be used on a bool`);
    }
    const prefix = e.prefix;
    return {
      ty: type,
      ev: (env) => {
        const old = read(env);
        const next = step(old);
        write(env, next);
        if (RT.trace) this.record(line, code, snap, env, { kind: 'assign', name: v.name, old: formatValue(old, type), value: formatValue(next, type) });
        return prefix ? next : old;
      },
      pure: false,
      node: e,
    };
  }

  private call(e: Expr & { kind: 'call' }, scope: Scope): CExpr {
    const args = e.args.map((a) => this.expr(a, scope));
    const line = e.line;
    const argCount = (n: number) => {
      if (args.length !== n) throw this.error('type', line, `\`${e.name}\` needs ${n} value${n === 1 ? '' : 's'} but got ${args.length}`);
    };
    const user = this.fns.get(e.name);
    if (user) return this.userCall(e, user, args, scope);
    switch (e.name) {
      case 'print': {
        const parts = args.map((a) => {
          const ae = a.ev;
          if (a.ty === 'str' || a.ty === 'endl') return (env: Env) => ae(env) as string;
          const t = this.num(a);
          return (env: Env) => formatValue(ae(env), t);
        });
        return {
          ty: 'void',
          ev: (env) => {
            if (RT.outputCut) {
              for (const a of args) a.ev(env); // still run the arguments (they may change variables)
              return undefined;
            }
            appendOutput(`${parts.map((p) => p(env)).join(' ')}\n`);
            return undefined;
          },
          pure: false,
          node: e,
        };
      }
      case 'sqrt': {
        argCount(1);
        const a = args[0] as CExpr;
        const c = converter(this.num(a), 'double', line);
        const ae = a.ev;
        return { ty: 'double', ev: (env) => (RT.libWork++, Math.sqrt(c(ae(env)) as number)), pure: a.pure, node: e };
      }
      case 'pow': {
        argCount(2);
        const [a, b] = args as [CExpr, CExpr];
        const ca = converter(this.num(a), 'double', line);
        const cb = converter(this.num(b), 'double', line);
        const ae = a.ev;
        const be = b.ev;
        return { ty: 'double', ev: (env) => (RT.libWork++, Math.pow(ca(ae(env)) as number, cb(be(env)) as number)), pure: a.pure && b.pure, node: e };
      }
      case 'abs': {
        argCount(1);
        const a = args[0] as CExpr;
        let ty = this.num(a);
        if (ty === 'bool') ty = 'int';
        const c = converter(a.ty as RuntimeType, ty, line);
        const ae = a.ev;
        const f =
          ty === 'int'
            ? (x: unknown) => {
                const v = x as number;
                if (v === INT_MIN) intOverflow(line, 'abs', '', v);
                return Math.abs(v) | 0;
              }
            : ty === 'll'
              ? (x: unknown) => ((x as bigint) < 0n ? -(x as bigint) : (x as bigint))
              : (x: unknown) => Math.abs(x as number);
        return { ty, ev: (env) => (RT.libWork++, f(c(ae(env)))), pure: a.pure, node: e };
      }
      case 'min':
      case 'max': {
        argCount(2);
        const [a, b] = args as [CExpr, CExpr];
        let ty = common(this.num(a), this.num(b));
        if (ty === 'bool') ty = 'int';
        const ca = converter(a.ty as RuntimeType, ty, line);
        const cb = converter(b.ty as RuntimeType, ty, line);
        const ae = a.ev;
        const be = b.ev;
        const isMin = e.name === 'min';
        return {
          ty,
          ev: (env) => {
            RT.libWork++;
            const x = ca(ae(env)) as number;
            const y = cb(be(env)) as number;
            return isMin ? (y < x ? y : x) : x < y ? y : x;
          },
          pure: a.pure && b.pure,
          node: e,
        };
      }
    }
    if (STD_UNSUPPORTED.has(e.name)) throw unsupported(`the function \`${e.name}\``, line);
    throw this.error('name', line, `the function \`${e.name}\` is used but never written`);
  }

  private userCall(e: Expr & { kind: 'call' }, fn: CompiledFn, args: CExpr[], scope: Scope): CExpr {
    const decl = fn.decl;
    const line = e.line;
    if (args.length !== decl.params.length) {
      throw this.error('type', line, `\`${decl.name}\` needs ${decl.params.length} value${decl.params.length === 1 ? '' : 's'} but got ${args.length}`);
    }
    const prepared = args.map((a, k) => {
      const p = decl.params[k] as { type: TypeName };
      return { ev: a.ev, convert: converter(this.num(a), p.type as RuntimeType, line), type: p.type as RuntimeType };
    });
    const snap = this.snapshot(scope);
    const name = decl.name;
    return {
      ty: decl.returnType === 'void' ? 'void' : decl.returnType,
      ev: (env) => {
        // A plain loop (not .map): each nested call should use as little of the JS stack as possible.
        const values: unknown[] = new Array(prepared.length);
        for (let k = 0; k < prepared.length; k++) {
          const p = prepared[k] as (typeof prepared)[number];
          values[k] = p.convert(p.ev(env));
        }
        if (RT.trace) this.record(line, `${name}(…)`, snap, env, { kind: 'call', call: `${name}(${values.map((v, k) => formatValue(v, (prepared[k] as { type: RuntimeType }).type)).join(', ')})` });
        return invoke(fn, values, line);
      },
      pure: false,
      node: e,
    };
  }
}

/** Local variables of a scope, in bytes. */
function scopeBytes(scope: Scope): number {
  return scope.order.reduce((sum, v) => sum + TYPE_BYTES[v.type], 0);
}

/** Counts `bytes` as in use while `run` runs (the variables of a block / loop). */
function withMemory(bytes: number, run: (env: Env) => Signal): (env: Env) => Signal {
  if (bytes === 0) return run;
  return (env) => {
    RT.mem += bytes;
    if (RT.mem > RT.peakMem) RT.peakMem = RT.mem;
    const sig = run(env);
    RT.mem -= bytes;
    return sig;
  };
}

function invoke(fn: CompiledFn, values: unknown[], line: number, entry = false): unknown {
  RT.calls++;
  const frame = entry ? 0 : fn.paramBytes; // the entry call's parameters are the input
  RT.mem += frame;
  if (RT.mem > RT.peakMem) RT.peakMem = RT.mem;
  if (RT.totalIters + RT.calls + RT.libWork > RT.maxWork) throw new PlaygroundError('limit', 'Stopped: too much work for this measurement.', line);
  if (++RT.depth > MAX_DEPTH) {
    throw new PlaygroundError('recursion', `Stopped: more than ${MAX_DEPTH_TEXT} nested calls (Line ${line}). Is the base case missing?`, line);
  }
  RT.lastCallLine = line;
  if (RT.depth > RT.maxDepth) RT.maxDepth = RT.depth;
  const env: Env = new Array(fn.nSlots);
  for (let k = 0; k < values.length; k++) env[fn.paramSlots[k] as number] = values[k];
  RT.ret = undefined;
  const sig = fn.body(env);
  RT.depth--;
  RT.mem -= frame;
  if (sig !== RETURN) {
    if (fn.decl.returnType !== 'void' && fn.decl.name !== 'main') {
      throw new PlaygroundError('runtime', at(fn.decl.line, null, `\`${fn.decl.name}\` ended without a return value`), fn.decl.line);
    }
    return fn.decl.name === 'main' && fn.decl.returnType !== 'void' ? 0 : undefined;
  }
  const r = RT.ret;
  RT.ret = undefined;
  return r;
}

function compareFn(op: string): (a: unknown, b: unknown) => boolean {
  switch (op) {
    case '<':
      return (a, b) => (a as number) < (b as number);
    case '<=':
      return (a, b) => (a as number) <= (b as number);
    case '>':
      return (a, b) => (a as number) > (b as number);
    case '>=':
      return (a, b) => (a as number) >= (b as number);
    case '==':
      return (a, b) => a === b;
    default:
      return (a, b) => a !== b;
  }
}

function firstVar(e: Expr): string | null {
  switch (e.kind) {
    case 'var':
      return e.name;
    case 'binary':
    case 'logical':
      return firstVar(e.left) ?? firstVar(e.right);
    case 'unary':
    case 'cast':
      return firstVar(e.arg);
    default:
      return null;
  }
}

export function typeName(t: TypeName): string {
  return t === 'll' ? 'long long' : t;
}

/** Turns a typed argument ("10", "1e18") into a value of the parameter's type. */
function argValue(raw: number | string | bigint, type: TypeName, name: string): unknown {
  const text = String(raw).trim();
  const bad = () => new PlaygroundError('type', `${name} must be ${type === 'double' ? 'a number' : 'a whole number'} (got "${text}")`, 0);
  switch (type) {
    case 'double': {
      const x = Number(text);
      if (text === '' || Number.isNaN(x)) throw bad();
      return x;
    }
    case 'bool':
      if (text === 'true' || text === '1') return true;
      if (text === 'false' || text === '0') return false;
      throw bad();
    case 'll':
    case 'int': {
      if (!/^[+-]?\d+$/.test(text)) throw bad();
      const big = BigInt(text);
      if (type === 'int') {
        if (big > BigInt(INT_MAX) || big < BigInt(INT_MIN)) throw new PlaygroundError('type', `${name} = ${text} doesn't fit in int (use long long)`, 0);
        return Number(big);
      }
      return BigInt.asIntN(64, big);
    }
    default:
      throw bad();
  }
}

// ---------- running ----------

/** Parses (if needed), compiles and runs. Never throws: errors come back in `error`. */
export function run(source: string | Program, options: RunOptions = {}): RunResult {
  RT = {
    out: [], outLen: 0, outputCut: false, warnings: [], warned: new Set(), loopIters: [], totalIters: 0, calls: 0, depth: 0,
    maxWork: options.maxWork ?? Infinity, globals: [], ret: undefined, trace: options.trace ? [] : null, traceCut: false, lastCallLine: 0, maxDepth: 0, mem: 0, peakMem: 0, libWork: 0, runawayAt: options.runawayAt ?? RUNAWAY_ITERATIONS,
  };
  let compiler: Compiler | null = null;
  let entryCall: string | null = null;
  let returnType: TypeName | null = null;
  let returnValue: string | null = null;
  let error: PlaygroundError | null = null;
  try {
    const program = typeof source === 'string' ? parseProgram(source) : source;
    compiler = new Compiler(program);
    const compiled = compiler.compileProgram();
    RT.globals = new Array(compiled.globalsCount());
    compiled.top([]);
    const entryName = options.entry ?? defaultEntry(program);
    if (entryName) {
      const fn = compiler.fns.get(entryName);
      if (!fn) throw new PlaygroundError('name', `There is no function called \`${entryName}\``, 0);
      const values = fn.decl.params.map((p) => argValue(options.args?.[p.name] ?? defaultArg(p.name), p.type, p.name));
      entryCall = `${fn.decl.name}(${values.map((v, k) => formatValue(v, (fn.decl.params[k] as { type: RuntimeType }).type)).join(', ')})`;
      returnType = fn.decl.returnType;
      const r = invoke(fn, values, fn.decl.line, true);
      if (fn.decl.returnType !== 'void' && r !== undefined) returnValue = formatValue(r, fn.decl.returnType as RuntimeType);
    }
  } catch (e) {
    if (e instanceof PlaygroundError) error = e;
    else if (e instanceof RangeError) {
      // The browser's own stack ran out before our 2,000-call limit: say how deep it really got.
      const depth = RT.maxDepth.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      error = new PlaygroundError('recursion', `Stopped: more than ${depth} nested calls (Line ${RT.lastCallLine}). Is the base case missing?`, RT.lastCallLine);
    } else throw e;
  }
  const loops: LoopStat[] = (compiler?.loops ?? []).map(({ id, ...l }) => ({ ...l, runs: [...l.runs], total: RT.loopIters[id] ?? 0 }));
  return {
    ok: error === null,
    error,
    output: RT.out.join(''),
    outputCut: RT.outputCut,
    entryCall,
    returnType,
    returnValue,
    loops,
    work: RT.totalIters + RT.calls + RT.libWork,
    calls: RT.calls,
    peakBytes: RT.peakMem,
    warnings: [...RT.warnings],
    trace: RT.trace,
    traceCut: RT.traceCut,
  };
}
