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

import type { Declarator, Expr, FunctionDecl, OpSemantics, Param, Program, Stmt, TypeName } from './ast';
import { PlaygroundError, at, unsupported } from './errors';
import { formatValue, withCommas, type RuntimeType } from './format';
import { parseSource, type LangId } from '../lang';
import { formatPrintf, parsePrintfFormat, type PrintfSpec } from './printf';

export const RUNAWAY_ITERATIONS = 10_000_000;

/** Bytes per variable, as in the mentor's notes ("int → 4B", "long z → 8B"). */
export const TYPE_BYTES: Record<TypeName, number> = { int: 4, ll: 8, double: 8, bool: 1, char: 1, void: 0 };
export const MAX_DEPTH = 2000;
export const TRACE_CAP = 2000;
const OUTPUT_CAP = 100_000; // characters
// Formatted once: at 2,000 nested calls there is no stack left for toLocaleString.
const MAX_DEPTH_TEXT = withCommas(MAX_DEPTH);
const RUNAWAY_TEXT = withCommas(RUNAWAY_ITERATIONS);
const INT_MAX = 2147483647;
const INT_MIN = -2147483648;
/** v2-arrays: an array bigger than this stops the run (docs/PLAYGROUND.md). */
export const MAX_ARRAY_ELEMENTS = 10_000_000;
/** An array parameter is passed as a pointer: 8 bytes on the stack of a (recursive) call. */
const POINTER_BYTES = 8;
/** Cells kept in a trace snapshot: the first 32 of a 1D array, the first 8 × 8 of a 2D one. */
const TRACE_CELLS = 32;
const TRACE_GRID = 8;

/** v2-arrays: an array value (passed by reference). `undefined` cells were never given a value. */
export interface ArrayValue {
  name: string;
  type: RuntimeType;
  dims: number[];
  data: unknown[];
}

/** Named constants from <climits>. */
const CONSTANTS: Record<string, { ty: RuntimeType; value: number | bigint }> = {
  INT_MAX: { ty: 'int', value: INT_MAX },
  INT_MIN: { ty: 'int', value: INT_MIN },
  LLONG_MAX: { ty: 'll', value: 9223372036854775807n },
  LLONG_MIN: { ty: 'll', value: -9223372036854775808n },
};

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

export interface TraceArray {
  /** The array's sizes: [5] or [3, 4]. */
  dims: number[];
  /** The kept cells as text ("—" = no value yet): the first 32 of a 1D array, rows of the first 8 × 8 of a 2D one. */
  cells: string[][];
  /** Cells read / written by this event, as [row, column] ([0, k] for 1D). */
  read: [number, number][];
  write: [number, number][];
  /** Loop variables used as an index of this array, and the cell they point at now (1D). */
  pointers: { name: string; index: number }[];
}

export interface TraceVar {
  name: string;
  value: string;
  /** v2-arrays: the cells, for the Variables panel. */
  array?: TraceArray;
}

export type TraceDetail =
  | { kind: 'declare'; name: string; value: string; initialized: boolean }
  | { kind: 'array'; name: string; size: string; initialized: boolean }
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
  /** How many calls are open (1 = the entry function; a `call` event is recorded in the caller). */
  depth: number;
}

export interface FunctionInfo {
  name: string;
  returnType: TypeName;
  params: { name: string; type: TypeName; dims?: number }[];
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
  /** The most calls open at one moment (1 = no recursion). */
  maxDepth: number;
}

export interface RunOptions {
  /** The function to run (default: the first one that isn't main; else main). */
  entry?: string;
  /** Parameter values by name (default N = 10, M = 5, others 0). Arrays: "7, 3, 9" or JSON "[[1, 2], [3, 4]]". */
  args?: Record<string, ArgInput>;
  trace?: boolean;
  /** Stop with a "limit" error after this much work (used by the complexity estimator). */
  maxWork?: number;
  /** Loop iterations before an "infinite loop" stop (default 10,000,000; lesson diagrams use less). */
  runawayAt?: number;
  /** The language of `source` (default C++). */
  lang?: LangId;
  /** The Input (stdin) box: what scanf / cin read. */
  stdin?: string;
}

export type ArgInput = number | string | bigint | boolean | number[] | number[][];

/** The default sample for an array parameter (10 values). */
export const DEFAULT_ARRAY = '5, 2, 8, 1, 9, 3, 7, 4, 10, 6';

export function listFunctions(program: Program): FunctionInfo[] {
  return program.functions.map((f) => ({
    name: f.name,
    returnType: f.returnType,
    params: f.params.map((p) => (p.dims ? { name: p.name, type: p.type, dims: p.dims.length } : { name: p.name, type: p.type })),
    line: f.line,
  }));
}

export function defaultEntry(program: Program): string | null {
  return program.functions.find((f) => f.name !== 'main')?.name ?? program.functions[0]?.name ?? null;
}

export function defaultArg(name: string): number {
  return name === 'N' || name === 'n' ? 10 : name === 'M' || name === 'm' ? 5 : 0;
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
  /** Array cells read / written since the last trace event. */
  access: { arr: ArrayValue; flat: number; write: boolean }[];
  /** The Input (stdin) box, and how much of it has been read. */
  stdin: string;
  inPos: number;
}

let RT: Runtime;

type Env = unknown[];
type Ty = RuntimeType | 'void' | 'str' | 'stream' | 'endl' | 'array';

interface CExpr {
  ty: Ty;
  ev: (env: Env) => unknown;
  /** No side effects: safe to evaluate again for the trace's "4 < 10". */
  pure: boolean;
  node: Expr;
  /** ty 'array': the array variable. */
  arr?: VarInfo;
}

interface VarInfo {
  name: string;
  type: RuntimeType;
  slot: number;
  global: boolean;
  /** v2-arrays: 0 for a plain variable, 1 or 2 for an array. */
  dims: number;
  /** Where it was declared (for "already declared on line 2"). */
  line: number;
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

const numeric = (t: Ty): t is RuntimeType => t === 'int' || t === 'll' || t === 'double' || t === 'bool' || t === 'char';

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
    case 'char':
      // 8-bit signed, like gcc on x86: 300 → 44
      if (from === 'bool') return (v) => (v ? 1 : 0);
      if (from === 'll') return (v) => Number(BigInt.asIntN(8, v as bigint));
      return (v) => (Math.trunc(v as number) << 24) >> 24;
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

  private declare(scope: Scope, name: string, type: TypeName, line: number, dims = 0): VarInfo {
    if (type === 'void') throw this.error('type', line, 'a variable cannot be void');
    const earlier = scope.vars.get(name);
    if (earlier) throw this.error('name', line, `\`${name}\` is already declared on line ${earlier.line}`);
    const global = this.fn === null;
    const info: VarInfo = { name, type, slot: global ? this.globalSlots++ : (this.fn as FnCtx).nSlots++, global, dims, line };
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

  /** Names used as an index of each array (`arr[i]` → i): drawn as pointers in the Variables panel. */
  private readonly indexNames = new Map<VarInfo, Set<string>>();

  /** A trace snapshot of the variables visible in `scope`. */
  private snapshot(scope: Scope): (env: Env) => TraceVar[] {
    const visible = scope.visible();
    const reads = visible.map((v) => ({ v, name: v.name, type: v.type, read: this.reader(v) }));
    const names = this.indexNames;
    return (env) => {
      const out: TraceVar[] = reads.map((r) => {
        const value = r.read(env);
        if (r.v.dims > 0) {
          if (value === undefined) return { name: r.name, value: '—' };
          return { name: r.name, value: arrayText(value as ArrayValue), array: traceArray(value as ArrayValue) };
        }
        return { name: r.name, value: value === undefined ? '—' : formatValue(value, r.type) };
      });
      // pointers: an index variable (in scope, a whole number) pointing inside a 1D array
      reads.forEach((r, k) => {
        const a = out[k]?.array;
        const used = names.get(r.v);
        if (!a || !used || a.dims.length !== 1) return;
        for (const name of used) {
          const ref = reads.find((x) => x.name === name && x.v.dims === 0);
          const value = ref?.read(env);
          if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < (a.dims[0] ?? 0)) a.pointers.push({ name, index: value });
        }
      });
      return out;
    };
  }

  private record(line: number, code: string, snap: (env: Env) => TraceVar[], env: Env, detail: TraceDetail): void {
    const trace = RT.trace;
    if (!trace) return;
    if (trace.length >= TRACE_CAP) {
      RT.traceCut = true;
      RT.access.length = 0;
      return;
    }
    const vars = snap(env);
    if (RT.access.length) {
      for (const acc of RT.access) {
        const tv = vars.find((v) => v.array && v.name === acc.arr.name);
        const target = tv?.array;
        if (!target) continue;
        const cols = acc.arr.dims[1] ?? 1;
        const cell: [number, number] = acc.arr.dims.length === 2 ? [Math.floor(acc.flat / cols), acc.flat % cols] : [0, acc.flat];
        (acc.write ? target.write : target.read).push(cell);
      }
      RT.access.length = 0;
    }
    trace.push({ line, code, detail, vars, output: RT.out.join(''), depth: RT.depth });
  }

  // ----- program -----

  compileProgram(): { top: (env: Env) => void; globalsCount: () => number } {
    // A function the student writes may reuse a built-in name (like pow): theirs wins (call() checks it first).
    // Signatures first, so functions can call each other (and themselves) in any order.
    for (const f of this.program.functions) {
      const paramBytes = f.params.reduce((sum, p) => sum + (p.dims ? POINTER_BYTES : TYPE_BYTES[p.type]), 0);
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
    const paramSlots = f.params.map((p) => this.declare(scope, p.name, p.type, f.line, p.dims?.length ?? 0).slot);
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
    const arrays = this.fn === null ? [] : scope.order.filter((v) => v.dims > 0).map((v) => v.slot);
    return withMemory(this.fn === null ? 0 : scopeBytes(scope), arrays.length ? releaseArrays(arrays, run) : run);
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
        const printing = e.ty === 'stream' || (s.expr.kind === 'call' && (s.expr.name === 'print' || (s.expr.name === 'printf' && this.program.lang === 'c')));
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
      if (d.dims) return this.arrayDecl(s, d, scope);
      const init = d.init ? this.expr(d.init, scope) : null;
      if (init && !numeric(init.ty)) throw this.badValue(init, d.line, 'store');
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

  /** `int a[N];`, `int a[5] = {1, 2};`, `int a[] = {4, 5};`, `long d[N][N];` */
  private arrayDecl(s: Stmt & { kind: 'decl' }, d: Declarator, scope: Scope): (env: Env) => void {
    const type = s.type as RuntimeType;
    const line = d.line;
    const sizes = (d.dims ?? []).map((x) => {
      if (!x) return null;
      const c = this.expr(x, scope);
      const t = this.num(c);
      if (t === 'double') throw this.error('type', line, `the size of \`${d.name}\` must be a whole number`);
      const conv = converter(t, 'll', line);
      const ev = c.ev;
      return (env: Env) => Number(conv(ev(env)) as bigint);
    });
    const list = (d.list ?? []).map((x) => {
      const c = this.expr(x, scope);
      const conv = converter(this.num(c), type, line);
      const ev = c.ev;
      return (env: Env) => conv(ev(env));
    });
    const hasList = d.list !== undefined;
    const global = this.fn === null;
    const info = this.declare(scope, d.name, type, line, sizes.length);
    const write = this.writer(info);
    const snap = this.snapshot(scope);
    const code = this.text(d);
    const name = d.name;
    return (env: Env) => {
      const dims = sizes.map((f) => (f ? f(env) : list.length));
      for (const n of dims) {
        if (n < 0) throw new PlaygroundError('runtime', at(line, null, `the size of \`${name}\` is ${n}: a size can't be negative`), line);
      }
      const total = dims.reduce((a, b) => a * b, 1);
      if (total > MAX_ARRAY_ELEMENTS) throw new PlaygroundError('runtime', at(line, null, `array too big for the playground (\`${name}\` would have ${withCommas(total)} elements; the limit is ${withCommas(MAX_ARRAY_ELEMENTS)})`), line);
      if (list.length > total) throw new PlaygroundError('runtime', at(line, null, `\`${name}\` has ${total} elements but ${list.length} values are given`), line);
      const data: unknown[] = new Array(total);
      if (hasList || global) {
        const zero = type === 'll' ? 0n : type === 'bool' ? false : 0;
        data.fill(zero);
        for (let k = 0; k < list.length; k++) data[k] = (list[k] as (env: Env) => unknown)(env);
      }
      const value: ArrayValue = { name, type, dims, data };
      if (!global) {
        RT.mem += total * TYPE_BYTES[type];
        if (RT.mem > RT.peakMem) RT.peakMem = RT.mem;
      }
      write(env, value);
      if (RT.trace) this.record(line, code, snap, env, { kind: 'array', name, size: dims.map((n) => withCommas(n)).join(' × '), initialized: hasList || global });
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
      if (RT.trace) this.record(s.line, code, snap, env, { kind: 'return', value: showResult(RT.ret, type as RuntimeType), fn: fn.name });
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
    return (env, result) => {
      // re-reading the values for the text must not count as reading the cells again
      const saved = RT.access.length;
      const text = values ? values(env) : null;
      RT.access.length = saved;
      this.record(e.line, code, snap, env, { kind: 'condition', context, values: text, result });
    };
  }

  private valuesText(e: Expr, scope: Scope): ((env: Env) => string) | null {
    if (e.kind !== 'binary' || !['<', '<=', '>', '>=', '==', '!='].includes(e.op)) return null;
    const left = this.expr(e.left, scope);
    const right = this.expr(e.right, scope);
    if (!left.pure || !right.pure || !numeric(left.ty) || !numeric(right.ty)) return null;
    const show = (c: CExpr) => (env: Env) => formatValue(c.ev(env), c.ty as RuntimeType);
    // arr[i] == k → "arr[2] = 9, 9 == 4"
    const cells = [e.left, e.right].filter((x): x is Expr & { kind: 'index' } => x.kind === 'index').map((x) => this.cellText(x, scope));
    if (cells.length) {
      const l0 = show(left);
      const r0 = show(right);
      return (env) => `${cells.map((c) => c(env)).join(', ')}, ${l0(env)} ${e.op} ${r0(env)}`;
    }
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

  /** "arr[2] = 9" for the trace (the cell already read without error when this runs). */
  private cellText(x: Expr & { kind: 'index' }, scope: Scope): (env: Env) => string {
    const acc = this.access(x, scope);
    return (env) => {
      const saved = RT.access.length;
      const arr = acc.array(env);
      const flat = acc.locate(env, arr);
      RT.access.length = saved;
      return `${acc.label(env)} = ${formatValue(arr.data[flat], acc.v.type)}`;
    };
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

  private badValue(e: CExpr, line: number, use: 'print' | 'store' | 'use' = 'use'): PlaygroundError {
    if (e.ty === 'str' || e.ty === 'endl') return unsupported('strings (text can only be printed)', line);
    if (e.ty === 'void' && e.node.kind === 'call') {
      // Class 6.5, rule 7: a call to a void function has no value to store or print
      const what = use === 'print' ? 'nothing to print' : use === 'store' ? 'nothing to store' : 'no value to use';
      const err = this.error('type', line, `${this.program.source.slice(e.node.start, e.node.end)} returns nothing (void), so there is ${what}. Rule 7 in the notes: you cannot store or print a call to a void function.`);
      err.compiler = `${this.program.lang === 'c' ? 'gcc' : 'g++'} says: invalid use of void expression`;
      return err;
    }
    if (e.ty === 'void') return this.error('type', line, `\`${this.text(e.node)}\` doesn't give a value (it is void)`);
    if (e.ty === 'array') return this.error('type', line, `\`${this.text(e.node)}\` is a whole array: use one element, like \`${this.text(e.node)}[i]\``);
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
        if (e.char) {
          const c = e.value;
          return { ty: 'char', ev: () => c, pure: true, node: e };
        }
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
          const constant = CONSTANTS[e.name];
          if (constant) {
            const value = constant.value;
            return { ty: constant.ty, ev: () => value, pure: true, node: e };
          }
          if (this.fns.has(e.name) || BUILTINS.has(e.name)) throw this.error('syntax', e.line, `\`${e.name}\` is a function: call it with ( )`);
          throw this.error('name', e.line, `\`${e.name}\` is used but never declared`);
        }
        if (v.dims > 0) return { ty: 'array', ev: this.reader(v), pure: true, node: e, arr: v };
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
      case 'index': {
        const acc = this.access(e, scope);
        const type = acc.v.type;
        return {
          ty: type,
          ev: (env) => {
            const arr = acc.array(env);
            const flat = acc.locate(env, arr);
            const value = arr.data[flat];
            if (value === undefined) throw unsetError(acc.label(env), e.line);
            if (RT.trace) RT.access.push({ arr, flat, write: false });
            return value;
          },
          pure: acc.pure,
          node: e,
        };
      }
    }
  }

  /** `a[i]` / `d[i][j]`: the array, its element type, and where the cell is (bounds checked). */
  private access(e: Expr & { kind: 'index' }, scope: Scope) {
    const indexes: Expr[] = [];
    let base: Expr = e;
    while (base.kind === 'index') {
      indexes.unshift(base.index);
      base = base.array;
    }
    if (base.kind !== 'var') throw this.error('syntax', e.line, `\`${this.text(base)}\` is not an array`);
    const v = scope.lookup(base.name);
    if (!v) throw this.error('name', e.line, `\`${base.name}\` is used but never declared`);
    if (v.dims === 0) throw this.error('type', e.line, `\`${v.name}\` is not an array, so \`${this.text(e)}\` can't be used`);
    if (indexes.length < v.dims) throw this.error('type', e.line, `\`${this.text(e)}\` is a whole row of the 2D array \`${v.name}\`: use one element, like \`${v.name}[i][j]\``);
    if (indexes.length > v.dims) throw this.error('type', e.line, `\`${v.name}\` has ${v.dims === 1 ? '1 dimension' : `${v.dims} dimensions`}, so \`${this.text(e)}\` has too many [ ]`);
    const idx = indexes.map((x) => {
      const c = this.expr(x, scope);
      const t = this.num(c);
      if (t === 'double') throw this.error('type', e.line, `an array index must be a whole number: \`${this.text(x)}\``);
      if (x.kind === 'var') {
        const set = this.indexNames.get(v) ?? new Set<string>();
        set.add(x.name);
        this.indexNames.set(v, set);
      }
      const conv = t === 'll' ? (val: unknown) => Number(val as bigint) : t === 'bool' ? (val: unknown) => (val ? 1 : 0) : (val: unknown) => val as number;
      const ev = c.ev;
      return { ev: (env: Env) => conv(ev(env)), pure: c.pure };
    });
    const read = this.reader(v);
    const name = v.name;
    const line = e.line;
    // the index values of the last locate (for labels like arr[2])
    let last: number[] = [];
    return {
      v,
      pure: idx.every((x) => x.pure),
      array: (env: Env) => read(env) as ArrayValue,
      locate: (env: Env, arr: ArrayValue): number => {
        const at0 = (idx[0] as { ev: (env: Env) => number }).ev(env);
        if (idx.length === 1) {
          last = [at0];
          const n = arr.dims[0] ?? 0;
          if (at0 < 0 || at0 >= n) throw rangeError(name, last, arr.dims, line);
          return at0;
        }
        const at1 = (idx[1] as { ev: (env: Env) => number }).ev(env);
        last = [at0, at1];
        const rows = arr.dims[0] ?? 0;
        const cols = arr.dims[1] ?? 0;
        if (at0 < 0 || at0 >= rows || at1 < 0 || at1 >= cols) throw rangeError(name, last, arr.dims, line);
        return at0 * cols + at1;
      },
      label: (env: Env) => {
        void env;
        return `${name}${last.map((k) => `[${k}]`).join('')}`;
      },
    };
  }

  private unary(e: Expr & { kind: 'unary' }, scope: Scope): CExpr {
    if (e.op === '&') throw this.error('type', e.line, `&${this.text(e.arg)} (the address of a variable) is only used with scanf here: scanf("%d", &${this.text(e.arg)})`);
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
  private arith(op: string, ty: RuntimeType, line: number, sem: OpSemantics = { div: 'trunc', overflow: 'wrap' }): (a: unknown, b: unknown) => unknown {
    const base = this.arithTrunc(op, ty, line);
    if (sem.div !== 'floor' || (op !== '/' && op !== '%') || ty === 'double') return base;
    // floor division (Python //): rounds down, and % takes the sign of the divisor
    if (ty === 'll') {
      return op === '/'
        ? (a, b) => {
            const q = base(a, b) as bigint;
            return ((a as bigint) % (b as bigint) !== 0n && ((a as bigint) < 0n) !== ((b as bigint) < 0n)) ? q - 1n : q;
          }
        : (a, b) => {
            const r = base(a, b) as bigint;
            return r !== 0n && (r < 0n) !== ((b as bigint) < 0n) ? r + (b as bigint) : r;
          };
    }
    return op === '/'
      ? (a, b) => {
          const q = base(a, b) as number;
          return (a as number) % (b as number) !== 0 && ((a as number) < 0) !== ((b as number) < 0) ? q - 1 : q;
        }
      : (a, b) => {
          const r = base(a, b) as number;
          return r !== 0 && (r < 0) !== ((b as number) < 0) ? r + (b as number) : r;
        };
  }

  /** C / C++ / Java arithmetic: `/` truncates towards 0, `%` has the sign of the dividend. */
  private arithTrunc(op: string, ty: RuntimeType, line: number): (a: unknown, b: unknown) => unknown {
    const zero = () => new PlaygroundError('runtime', at(line, null, op === '%' ? 'division by zero (% 0)' : 'division by zero'), line);
    if (op === '^' || op === '&' || op === '|') {
      if (ty === 'double') throw this.error('type', line, `${op} needs whole numbers`);
      if (ty === 'll') return op === '^' ? (a, b) => (a as bigint) ^ (b as bigint) : op === '&' ? (a, b) => (a as bigint) & (b as bigint) : (a, b) => (a as bigint) | (b as bigint);
      return op === '^' ? (a, b) => ((a as number) ^ (b as number)) | 0 : op === '&' ? (a, b) => (a as number) & (b as number) : (a, b) => (a as number) | (b as number);
    }
    if (ty === 'int' || ty === 'bool' || ty === 'char') {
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
    if (e.op === '^') {
      // `10^5` is XOR in C++, not a power: say so once (the notes' Class 6 point)
      const l0 = e.left.kind === 'num' ? e.left.raw : this.text(e.left);
      const r0 = e.right.kind === 'num' ? e.right.raw : this.text(e.right);
      const line = e.line;
      const langName = this.program.lang === 'c' ? 'C' : 'C++';
      const cmp = e.left.kind === 'binary' && ['<', '<=', '>', '>=', '==', '!='].includes(e.left.op) ? e.left : null;
      const text = cmp
        ? // `i<=10^5`: the comparison is checked first, so this is (i<=10)^5, which is never 0
          at(line, null, `\`${this.text(e)}\` is (${l0})^${r0} in ${langName}: \`${cmp.op}\` is checked before \`^\`, and \`^\` is XOR (a bit operation), not a power. Write the number instead${cmp.right.kind === 'num' && cmp.right.raw === '10' && e.right.kind === 'num' ? ` (1${'0'.repeat(Number(e.right.raw))})` : ''}.`)
        : at(line, null, `\`${l0}^${r0}\` is XOR (a bit operation) in ${langName}, not a power. For ${l0} to the power ${r0} use pow(${l0}, ${r0})${e.left.kind === 'num' && e.right.kind === 'num' && e.left.raw === '10' ? ` or write 1${'0'.repeat(Number(e.right.raw))}` : ''}.`);
      const f0 = this.arith('^', ty, line);
      const lc0 = converter(lt, ty, line);
      const rc0 = converter(rt, ty, line);
      return {
        ty,
        ev: (env) => {
          warn(text);
          return f0(lc0(le(env)), rc0(re(env)));
        },
        pure,
        node: e,
      };
    }
    const f = this.arith(e.op, ty, e.line, e.sem);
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
    if (e.target.kind === 'index') return this.assignCell(e, e.target, scope);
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
      const f = this.arith(op, ty, line, e.sem);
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

  /** `a[i] = …`, `a[i] += …` */
  private assignCell(e: Expr & { kind: 'assign' }, target: Expr & { kind: 'index' }, scope: Scope): CExpr {
    const acc = this.access(target, scope);
    const value = this.expr(e.value, scope);
    const vt = this.num(value);
    const type = acc.v.type;
    const line = e.line;
    const snap = this.snapshot(scope);
    const code = this.text(e);
    const ve = value.ev;
    let compute: (old: unknown, env: Env) => unknown;
    if (e.op === '=') {
      const convert = converter(vt, type, line);
      compute = (_old, env) => convert(ve(env));
    } else {
      const op = e.op.slice(0, 1);
      let ty = common(type, vt);
      if (op === '%' && ty === 'double') throw this.error('type', line, '% needs whole numbers');
      if (ty === 'bool') ty = 'int';
      const f = this.arith(op, ty, line, e.sem);
      const lc = converter(type, ty, line);
      const rc = converter(vt, ty, line);
      const back = converter(ty, type, line);
      compute = (old, env) => back(f(lc(old), rc(ve(env))));
    }
    const compound = e.op !== '=';
    return {
      ty: type,
      ev: (env) => {
        const arr = acc.array(env);
        const flat = acc.locate(env, arr);
        const label = acc.label(env);
        const old = arr.data[flat];
        if (compound && old === undefined) throw unsetError(label, line);
        const next = compute(old, env);
        arr.data[flat] = next;
        if (RT.trace) {
          RT.access.push({ arr, flat, write: true });
          this.record(line, code, snap, env, { kind: 'assign', name: label, old: old === undefined ? '—' : formatValue(old, type), value: formatValue(next, type) });
        }
        return next;
      },
      pure: false,
      node: e,
    };
  }

  private incdec(e: Expr & { kind: 'incdec' }, scope: Scope): CExpr {
    if (e.target.kind === 'index') return this.incdecCell(e, e.target, scope);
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

  /** `a[i]++`, `--d[i][j]` */
  private incdecCell(e: Expr & { kind: 'incdec' }, target: Expr & { kind: 'index' }, scope: Scope): CExpr {
    const acc = this.access(target, scope);
    const type = acc.v.type;
    const line = e.line;
    if (type === 'bool') throw this.error('type', line, `${e.op} can't be used on a bool`);
    const one = converter('int', type, line)(1);
    const f = this.arith(e.op === '++' ? '+' : '-', type, line);
    const snap = this.snapshot(scope);
    const code = this.text(e);
    const prefix = e.prefix;
    return {
      ty: type,
      ev: (env) => {
        const arr = acc.array(env);
        const flat = acc.locate(env, arr);
        const label = acc.label(env);
        const old = arr.data[flat];
        if (old === undefined) throw unsetError(label, line);
        const next = f(old, one);
        arr.data[flat] = next;
        if (RT.trace) {
          RT.access.push({ arr, flat, write: true });
          this.record(line, code, snap, env, { kind: 'assign', name: label, old: formatValue(old, type), value: formatValue(next, type) });
        }
        return prefix ? next : old;
      },
      pure: false,
      node: e,
    };
  }

  private call(e: Expr & { kind: 'call' }, scope: Scope): CExpr {
    // input / output built-ins look at their arguments themselves (&x is not a value)
    if (!this.fns.has(e.name)) {
      if (this.program.lang === 'c' && e.name === 'printf') return this.printf(e, scope);
      if ((this.program.lang === 'c' && e.name === 'scanf') || e.name === '__cin') return this.readInput(e, scope);
      if (e.name === '__input') return this.inputValue(e, scope);
    }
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

  /** C's printf, formatted exactly like gcc (docs/LANGUAGES.md; tests/c-semantics.json). */
  private printf(e: Expr & { kind: 'call' }, scope: Scope): CExpr {
    const line = e.line;
    const fmtNode = e.args[0];
    if (!fmtNode || fmtNode.kind !== 'str') throw this.error('type', line, 'printf needs the format text first, in " " (like printf("%d\\n", x))');
    const specs = parsePrintfFormat(fmtNode.value, (msg) => this.error('syntax', line, msg));
    const wanted = specs.filter((s): s is PrintfSpec & { kind: 'conv' } => s.kind === 'conv');
    const valueNodes = e.args.slice(1);
    if (valueNodes.length !== wanted.length) {
      throw this.error('type', line, `printf has ${wanted.length} % code${wanted.length === 1 ? '' : 's'} but ${valueNodes.length} value${valueNodes.length === 1 ? '' : 's'} after the text`);
    }
    const values = valueNodes.map((n, k) => {
      const c = this.expr(n, scope);
      const spec = wanted[k] as PrintfSpec & { kind: 'conv' };
      const shown = this.text(n);
      if (c.ty === 'void') throw this.badValue(c, line, 'print');
      if (spec.conv === 's') {
        if (c.ty !== 'str') throw this.error('type', line, `%s prints text in " ", but \`${shown}\` is ${c.ty === 'array' ? 'an array' : `a ${typeName(c.ty as TypeName)}`}`);
        return { ev: c.ev, ty: 'str' as const };
      }
      if (!numeric(c.ty)) throw this.badValue(c, line, 'print');
      const ty = c.ty;
      const isFloatConv = 'feEgG'.includes(spec.conv);
      if (isFloatConv && ty !== 'double') throw this.error('type', line, `%${spec.conv} prints a double, but \`${shown}\` is ${ty === 'll' ? 'a long long' : `a whole number (${typeName(ty)})`}: use %${ty === 'll' ? 'lld' : 'd'}`);
      if (!isFloatConv && ty === 'double') throw this.error('type', line, `%${spec.conv} prints a whole number, but \`${shown}\` is a double: use %f (or %.2f)`);
      if (!isFloatConv && ty === 'll' && spec.length === '' && spec.conv !== 'c') throw this.error('type', line, `%${spec.conv} prints an int, but \`${shown}\` is a long long: use %lld`);
      return { ev: c.ev, ty };
    });
    return {
      ty: 'int',
      ev: (env) => {
        const vals = values.map((v) => ({ ty: v.ty, value: v.ev(env) }));
        const text = formatPrintf(specs, vals);
        if (!RT.outputCut) appendOutput(text);
        RT.libWork++;
        return text.length;
      },
      pure: false,
      node: e,
    };
  }

  /** scanf("%d %d", &a, &b) in C, `cin >> a >> b` in C++: read from the Input box into each target. */
  private readInput(e: Expr & { kind: 'call' }, scope: Scope): CExpr {
    const line = e.line;
    let targets: Expr[];
    if (e.name === 'scanf') {
      const fmtNode = e.args[0];
      if (!fmtNode || fmtNode.kind !== 'str') throw this.error('type', line, 'scanf needs the format text first, in " " (like scanf("%d", &x))');
      const convs = parsePrintfFormat(fmtNode.value, (msg) => this.error('syntax', line, msg)).filter((s) => s.kind === 'conv');
      const rest = e.args.slice(1);
      if (rest.length !== convs.length) throw this.error('type', line, `scanf has ${convs.length} % code${convs.length === 1 ? '' : 's'} but ${rest.length} place${rest.length === 1 ? '' : 's'} to put values`);
      targets = rest.map((a) => {
        if (a.kind !== 'unary' || a.op !== '&') throw this.error('type', line, `scanf needs & before the variable: &${this.text(a)} (where to put the value)`);
        return a.arg;
      });
    } else targets = e.args;
    const reads = targets.map((target) => {
      const value: Expr = { line: target.line, col: target.col, start: target.start, end: target.end, kind: 'call', name: '__input', args: [target] };
      const assign: Expr = { line: target.line, col: target.col, start: target.start, end: target.end, kind: 'assign', op: '=', target, value };
      return this.expr(assign, scope).ev;
    });
    return {
      ty: e.name === 'scanf' ? 'int' : 'void',
      ev: (env) => {
        for (const r of reads) r(env);
        return reads.length;
      },
      pure: false,
      node: e,
    };
  }

  /** The next value from the Input box, for a target of this type. */
  private inputValue(e: Expr & { kind: 'call' }, scope: Scope): CExpr {
    const target = this.expr(e.args[0] as Expr, scope);
    const ty = this.num(target);
    const line = e.line;
    const read = (pattern: RegExp, what: string): string => {
      const rest = RT.stdin.slice(RT.inPos);
      const skipped = rest.length - rest.trimStart().length;
      const text = rest.trimStart();
      if (text === '') throw new PlaygroundError('runtime', `The program wanted more input (line ${line}), but the Input box is empty.`, line);
      const m = pattern.exec(text);
      if (!m) throw new PlaygroundError('runtime', at(line, null, `the Input box has \`${text.split(/\s/)[0]}\` next, but ${what} is expected`), line);
      RT.inPos += skipped + m[0].length;
      return m[0];
    };
    return {
      ty,
      ev: () => {
        switch (ty) {
          case 'double':
            return Number(read(/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/, 'a number'));
          case 'll':
            return BigInt.asIntN(64, BigInt(read(/^[+-]?\d+/, 'a whole number')));
          case 'char':
            return read(/^\S/, 'a character').charCodeAt(0);
          case 'bool':
            return read(/^[+-]?\d+/, 'a number (0 or 1)') !== '0';
          default: {
            const v = BigInt(read(/^[+-]?\d+/, 'a whole number'));
            const w = Number(BigInt.asIntN(32, v));
            if (BigInt(w) !== v) warn(at(line, null, `int overflow: ${v} doesn't fit in int. Use long long.`));
            return w;
          }
        }
      },
      pure: false,
      node: e,
    };
  }

  private userCall(e: Expr & { kind: 'call' }, fn: CompiledFn, args: CExpr[], scope: Scope): CExpr {
    const decl = fn.decl;
    const line = e.line;
    if (args.length !== decl.params.length) {
      throw this.error('type', line, `\`${decl.name}\` needs ${decl.params.length} value${decl.params.length === 1 ? '' : 's'} but got ${args.length}`);
    }
    const prepared = args.map((a, k) => {
      const p = decl.params[k] as Param;
      const wantDims = p.dims?.length ?? 0;
      if (wantDims > 0) {
        if (a.ty !== 'array' || (a.arr?.dims ?? 0) !== wantDims) {
          throw this.error('type', line, `\`${decl.name}\` needs ${wantDims === 2 ? 'a 2D array' : 'an array'} for \`${p.name}\`, but got \`${this.text(a.node)}\``);
        }
        if (a.arr && a.arr.type !== p.type) throw this.error('type', line, `\`${p.name}\` is an array of ${typeName(p.type)}, but \`${a.arr.name}\` holds ${typeName(a.arr.type)}`);
        // by reference: the same array
        return { ev: a.ev, convert: (x: unknown) => x, type: p.type as RuntimeType, isArray: true };
      }
      return { ev: a.ev, convert: converter(this.num(a), p.type as RuntimeType, line), type: p.type as RuntimeType, isArray: false };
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
        if (RT.trace) {
          const shown = values.map((v, k) => ((prepared[k] as { isArray: boolean }).isArray ? (v as ArrayValue).name : formatValue(v, (prepared[k] as { type: RuntimeType }).type)));
          this.record(line, `${name}(…)`, snap, env, { kind: 'call', call: `${name}(${shown.join(', ')})` });
        }
        return invoke(fn, values, line);
      },
      pure: false,
      node: e,
    };
  }
}

/** Local variables of a scope, in bytes. */
function scopeBytes(scope: Scope): number {
  return scope.order.reduce((sum, v) => sum + (v.dims > 0 ? 0 : TYPE_BYTES[v.type]), 0);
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

/** At the end of a block, its arrays stop using memory. */
function releaseArrays(slots: number[], run: (env: Env) => Signal): (env: Env) => Signal {
  return (env) => {
    const sig = run(env);
    for (const slot of slots) {
      const a = env[slot] as ArrayValue | undefined;
      if (a) {
        RT.mem -= a.data.length * TYPE_BYTES[a.type];
        env[slot] = undefined;
      }
    }
    return sig;
  };
}

function unsetError(label: string, line: number): PlaygroundError {
  return new PlaygroundError('runtime', at(line, null, `\`${label}\` is read before it was given a value (in real C++ it would be a random garbage value).`), line);
}

function rangeError(name: string, idx: number[], dims: number[], line: number): PlaygroundError {
  const label = `${name}${idx.map((k) => `[${k}]`).join('')}`;
  const span = (n: number) => (n === 0 ? 'no indexes' : `indexes 0 … ${n - 1}`);
  const has =
    dims.length === 1
      ? `${name} has ${withCommas(dims[0] ?? 0)} element${dims[0] === 1 ? '' : 's'} (${span(dims[0] ?? 0)})`
      : `${name} has ${dims[0]} × ${dims[1]} elements (rows: ${span(dims[0] ?? 0)}; columns: ${span(dims[1] ?? 0)})`;
  return new PlaygroundError('runtime', at(line, null, `\`${label}\` is out of range: ${has}.`), line);
}

/** "[7, 3, 9, 1, 5]" (first 12 values), "[[1, 2], [3, 4]]" for 2D (first rows). */
function arrayText(a: ArrayValue): string {
  const cell = (x: unknown) => (x === undefined ? '—' : formatValue(x, a.type));
  if (a.dims.length === 1) {
    const shown = a.data.slice(0, 12).map(cell);
    return `[${shown.join(', ')}${a.data.length > 12 ? ', …' : ''}]`;
  }
  const cols = a.dims[1] ?? 0;
  const rows = Math.min(a.dims[0] ?? 0, 4);
  const out: string[] = [];
  for (let r = 0; r < rows; r++) {
    const row = a.data.slice(r * cols, r * cols + Math.min(cols, 6)).map(cell);
    out.push(`[${row.join(', ')}${cols > 6 ? ', …' : ''}]`);
  }
  return `[${out.join(', ')}${(a.dims[0] ?? 0) > 4 ? ', …' : ''}]`;
}

function traceArray(a: ArrayValue): TraceArray {
  const cell = (x: unknown) => (x === undefined ? '—' : formatValue(x, a.type));
  if (a.dims.length === 1) return { dims: [...a.dims], cells: [a.data.slice(0, TRACE_CELLS).map(cell)], read: [], write: [], pointers: [] };
  const cols = a.dims[1] ?? 0;
  const cells: string[][] = [];
  for (let r = 0; r < Math.min(a.dims[0] ?? 0, TRACE_GRID); r++) cells.push(a.data.slice(r * cols, r * cols + Math.min(cols, TRACE_GRID)).map(cell));
  return { dims: [...a.dims], cells, read: [], write: [], pointers: [] };
}

/** A value as the playground shows a RESULT: a bool is true / false ("search(…) returned true"). */
export function showResult(value: unknown, type: RuntimeType): string {
  return type === 'bool' ? (value ? 'true' : 'false') : formatValue(value, type);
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
function argValue(raw: number | string | bigint | boolean, type: TypeName, name: string): unknown {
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

/** An array argument: "7, 3, 9", "[7, 3, 9]", a JSON 2D array, or a JS array. */
function arrayArg(raw: ArgInput, p: Param, colsHint: number | null): ArrayValue {
  const dims = p.dims?.length ?? 1;
  const name = p.name;
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    const text = raw.trim();
    if (text.startsWith('[')) {
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new PlaygroundError('type', `${name} must be values separated by commas, like 7, 3, 9 (got "${text}")`, 0);
      }
    } else parsed = text === '' ? [] : text.split(',').map((x) => x.trim());
  } else if (!Array.isArray(raw)) parsed = [raw];
  if (!Array.isArray(parsed)) throw new PlaygroundError('type', `${name} must be a list of values`, 0);
  const one = (x: unknown) => argValue(typeof x === 'number' || typeof x === 'string' || typeof x === 'bigint' ? x : String(x), p.type, `each value of ${name}`);
  if (dims === 1) {
    if (parsed.some((x) => Array.isArray(x))) throw new PlaygroundError('type', `${name} is a 1D array: give values like 7, 3, 9`, 0);
    if (parsed.length > MAX_ARRAY_ELEMENTS) throw new PlaygroundError('runtime', `array too big for the playground (${name})`, 0);
    return { name, type: p.type as RuntimeType, dims: [parsed.length], data: parsed.map(one) };
  }
  const rows = parsed.map((r) => (Array.isArray(r) ? r : [r]));
  const cols = colsHint ?? Math.max(0, ...rows.map((r) => r.length));
  if (rows.some((r) => r.length > cols)) throw new PlaygroundError('type', `a row of ${name} has more than ${cols} values`, 0);
  if (rows.length * cols > MAX_ARRAY_ELEMENTS) throw new PlaygroundError('runtime', `array too big for the playground (${name})`, 0);
  const data: unknown[] = new Array(rows.length * cols);
  rows.forEach((r, i) => r.forEach((x, j) => (data[i * cols + j] = one(x))));
  return { name, type: p.type as RuntimeType, dims: [rows.length, cols], data };
}

/** A written size like `100` in `int m[][100]` (null when it isn't a plain number). */
function literalSize(e: Expr | null | undefined): number | null {
  return e && e.kind === 'num' && !e.isFloat ? e.value : null;
}

// ---------- running ----------

/** Parses (if needed), compiles and runs. Never throws: errors come back in `error`. */
export function run(source: string | Program, options: RunOptions = {}): RunResult {
  RT = {
    out: [], outLen: 0, outputCut: false, warnings: [], warned: new Set(), loopIters: [], totalIters: 0, calls: 0, depth: 0,
    maxWork: options.maxWork ?? Infinity, globals: [], ret: undefined, trace: options.trace ? [] : null, traceCut: false, lastCallLine: 0, maxDepth: 0, mem: 0, peakMem: 0, libWork: 0, runawayAt: options.runawayAt ?? RUNAWAY_ITERATIONS, access: [], stdin: options.stdin ?? '', inPos: 0,
  };
  let compiler: Compiler | null = null;
  let entryCall: string | null = null;
  let returnType: TypeName | null = null;
  let returnValue: string | null = null;
  let error: PlaygroundError | null = null;
  try {
    const program = typeof source === 'string' ? parseSource(source, options.lang ?? 'cpp') : source;
    compiler = new Compiler(program);
    const compiled = compiler.compileProgram();
    RT.globals = new Array(compiled.globalsCount());
    compiled.top([]);
    const entryName = options.entry ?? defaultEntry(program);
    if (entryName) {
      const fn = compiler.fns.get(entryName);
      if (!fn) throw new PlaygroundError('name', `There is no function called \`${entryName}\``, 0);
      const values = fn.decl.params.map((p) => {
        const given = options.args?.[p.name];
        if (p.dims) return arrayArg(given ?? DEFAULT_ARRAY, p, literalSize(p.dims[1]));
        if (Array.isArray(given)) throw new PlaygroundError('type', `${p.name} is a single value, not a list`, 0);
        return argValue((given as number | string | bigint | boolean | undefined) ?? defaultArg(p.name), p.type, p.name);
      });
      entryCall = `${fn.decl.name}(${values.map((v, k) => (fn.decl.params[k]?.dims ? arrayText(v as ArrayValue) : formatValue(v, (fn.decl.params[k] as { type: RuntimeType }).type))).join(', ')})`;
      returnType = fn.decl.returnType;
      const r = invoke(fn, values, fn.decl.line, true);
      if (fn.decl.returnType !== 'void' && r !== undefined) returnValue = showResult(r, fn.decl.returnType as RuntimeType);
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
    maxDepth: RT.maxDepth,
  };
}
