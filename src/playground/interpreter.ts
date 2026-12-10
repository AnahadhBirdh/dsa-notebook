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

import type { Declarator, Expr, FunctionDecl, OpSemantics, Param, Program, StlType, Stmt, TypeName, ValType } from './ast';
import { isStl, valTypeText } from '../lang/ir';
import * as STL from './stl';
import type { Container, IterV, MapV, PairV, SetV, VecV } from './stl';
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
  /** The same, up to 64 (the nested-rows scene labels every cube). */
  allValues?: string[];
  /** The value that made the check false and ended this run (absent after a break / return). */
  end?: string;
  /** Which start of the outer loop this run belongs to (1 = the first time the outer loop ran; a
   * function called twice starts its loops twice). */
  start?: number;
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
  /** How many separate times this loop started (a loop in a function called 3 times: 3). */
  starts?: number;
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
  /** A 1D array longer than the kept cells: its last 3 cells (drawn after "…"). */
  tail?: string[];
}

export interface TraceVar {
  name: string;
  value: string;
  /** v2-arrays: the cells, for the Variables panel. */
  array?: TraceArray;
  /** v4-stl: a container, for its picture (docs/STL_V4.md "Pictures"). */
  container?: TraceContainer;
}

/** A container as the pictures draw it (first 32 elements / buckets of 8 entries). */
export type TraceContainer =
  | { kind: 'vector'; cells: string[]; size: number; capacity: number }
  | { kind: 'hash'; set: boolean; buckets: string[][]; size: number; bucketCount: number }
  | { kind: 'sorted'; set: boolean; keys: string[]; values: string[] | null; size: number }
  | { kind: 'pair'; first: string; second: string };

export type TraceDetail =
  | { kind: 'declare'; name: string; value: string; initialized: boolean }
  | { kind: 'array'; name: string; size: string; initialized: boolean }
  | { kind: 'assign'; name: string; old: string; value: string }
  | { kind: 'condition'; context: 'loop' | 'if'; values: string | null; result: boolean }
  | { kind: 'print'; text: string }
  | { kind: 'call'; call: string; fn?: string; copies?: { param: string; value: string }[] }
  /** callLine / callText: where it was called from; early: `return;` before the last line; end: a void
   * function reached its last line; dropped: the caller ignores the returned value. */
  | { kind: 'return'; value: string | null; fn: string; callLine?: number | null; callText?: string | null; early?: boolean; end?: boolean; dropped?: boolean }
  /** v4-stl: an operation on a container (push_back, insert, erase, find…). */
  | { kind: 'container'; name: string; op: string; detail: ContainerOp };

/** What a container operation did, for the pictures' animation. */
export type ContainerOp =
  | { op: 'push'; index: number; grew: { from: number; to: number } | null }
  | { op: 'pop' }
  | { op: 'insert'; index: number; shifted: number }
  | { op: 'erase'; index: number; shifted: number }
  | { op: 'hash'; key: string; bucket: number; found: boolean | null; action: 'find' | 'insert' | 'erase' | 'update' }
  | { op: 'tree'; key: string; found: boolean | null; action: 'find' | 'insert' | 'erase' | 'update' }
  | { op: 'other' };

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
  params: { name: string; type: TypeName; dims?: number; stl?: string }[];
  line: number;
  /** v4: the C++ return type when it is a container ("vector<int>"). */
  returns?: string;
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
    params: f.params.map((p) => ({ name: p.name, type: p.type, ...(p.dims ? { dims: p.dims.length } : {}), ...(p.stl ? { stl: `${valTypeText(p.stl)}${p.ref ? '&' : ''}` } : {}) })),
    line: f.line,
    ...(f.returnStl ? { returns: valTypeText(f.returnStl) } : {}),
  }));
}

/** How the Run / Explain menus show a function: "the program (main)", "Solution::twoSum(vector<int>& nums, int target)". */
export function functionLabel(f: FunctionInfo): string {
  if (f.name === 'main') return 'the program (main)';
  return `${f.name}(${f.params.map((p) => (p.stl ? `${p.stl} ${p.name}` : `${typeName(p.type)} ${p.name}${p.dims ? '[]'.repeat(p.dims) : ''}`)).join(', ')})`;
}

/** A function by name; `twoSum` also finds a LeetCode method `Solution::twoSum`. */
export function resolveEntry(program: Program, name: string): string | null {
  if (program.functions.some((f) => f.name === name)) return name;
  const methods = program.functions.filter((f) => f.name.endsWith(`::${name}`));
  return methods.length === 1 ? (methods[0] as FunctionDecl).name : null;
}

export function defaultEntry(program: Program): string | null {
  // a LeetCode-style class: its first public method (docs/STL_V4.md "LeetCode format")
  const lc = program.leetcode?.methods[0];
  if (lc && !program.functions.some((f) => f.name === 'main')) return lc;
  return program.functions.find((f) => f.name !== 'main' && !f.className)?.name ?? lc ?? program.functions.find((f) => f.name !== 'main')?.name ?? program.functions[0]?.name ?? null;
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
  loopStarts: number[];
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
  /** Part 30: `v[i]` on a vector of numbers, read or written (drawn like an array's cells). */
  vecAccess: { vec: unknown; index: number; write: boolean }[];
  /** The Input (stdin) box, and how much of it has been read. */
  stdin: string;
  inPos: number;
  /** The entry function (its returned containers are the output, not auxiliary memory). */
  entryName: string | null;
  /** Open calls (traced runs): where each was called from, for "back on line 12, `fact(4)` becomes 24". */
  callSites: { line: number; text: string }[];
}

let RT: Runtime;

type Env = unknown[];
type Ty = RuntimeType | 'void' | 'str' | 'stream' | 'endl' | 'array' | 'obj';

/** v4-stl: the type of an object value (a container, a pair, an iterator, a comparator, a class). */
type ObjT = StlType | { k: 'iter'; of: StlType } | { k: 'cmp' };

/** Somewhere a value lives (a variable, a container's element, a pair's member): read and write it. */
interface Place {
  get: (env: Env) => unknown;
  set: (env: Env, value: unknown) => void;
}

interface CExpr {
  ty: Ty;
  ev: (env: Env) => unknown;
  /** No side effects: safe to evaluate again for the trace's "4 < 10". */
  pure: boolean;
  node: Expr;
  /** ty 'array': the array variable. */
  arr?: VarInfo;
  /** ty 'obj': its type. */
  vt?: ObjT;
  /** A new value (a call's result, a list, a constructed container): no copy is needed to keep it. */
  temp?: boolean;
  /** v4: an element / member that can be assigned to. */
  place?: Place;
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
  /** v4-stl: a container / pair / iterator variable. */
  vt?: ObjT;
}

class Scope {
  readonly vars = new Map<string, VarInfo>();
  readonly order: VarInfo[] = [];
  /** A function's parameters (its body's own variables may not reuse these names). */
  params: string | null = null;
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
  /** Where the function starts in the source (rule 1: a function is used after it is written). */
  start?: number;
  className?: string | null;
  /** v4: a container return type, and the local names it returns (`return pf;`: the output). */
  returnStl?: StlType | null;
  returned?: Set<string>;
}

interface CompiledFn {
  decl: FunctionDecl;
  /** The line of its closing `}`. */
  endLine?: number;
  nSlots: number;
  paramSlots: number[];
  /** v4: containers passed by value (copies, released when the call ends). */
  byValueSlots: number[];
  /** The parameters' bytes: on the stack for every call except the first (the input). */
  paramBytes: number;
  body: (env: Env) => Signal;
}

// ---------- helpers ----------

const BUILTINS = new Set(['print', 'sqrt', 'abs', 'min', 'max', 'pow']);
const STD_UNSUPPORTED = new Set([
  'sort', 'swap', 'reverse', 'log', 'log2', 'log10', 'floor', 'ceil', 'round', 'exp', 'gcd', '__gcd', 'memset', 'strlen',
  'to_string', 'rand', 'srand', 'time', 'fabs', 'cbrt', 'getline', 'puts',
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

  private declare(scope: Scope, name: string, type: TypeName, line: number, dims = 0, vt?: ObjT, initText: string | null = null): VarInfo {
    if (type === 'void' && !vt) throw this.error('type', line, 'a variable cannot be void');
    // the function body's own block is the parameters' block: `int a = 20;` re-declares parameter a
    const params = scope.parent?.params;
    if (params && scope.parent?.vars.has(name)) {
      const err = this.error('name', line, `${name} is already a variable of ${params} (a parameter). Declaring it again in the same block is an error. To change it, write \`${name} = ${initText ?? '…'};\` without \`${typeName(type)}\`.`);
      err.compiler = this.program.lang === 'c' ? `gcc says: '${name}' redeclared as different kind of symbol` : `g++ says: declaration of '${typeName(type)} ${name}' shadows a parameter`;
      throw err;
    }
    const earlier = scope.vars.get(name);
    if (earlier) throw this.error('name', line, `\`${name}\` is already declared on line ${earlier.line}`);
    const global = this.fn === null;
    const info: VarInfo = { name, type: vt ? 'int' : (type as RuntimeType), slot: global ? this.globalSlots++ : (this.fn as FnCtx).nSlots++, global, dims, line, ...(vt ? { vt } : {}) };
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

  /** Rule 1 in C: functions used before they are written (gcc warns and runs). */
  readonly ruleOneWarnings: string[] = [];

  /** Names used as an index of each array (`arr[i]` → i): drawn as pointers in the Variables panel. */
  private readonly indexNames = new Map<VarInfo, Set<string>>();

  /** A trace snapshot of the variables visible in `scope`. */
  private snapshot(scope: Scope): (env: Env) => TraceVar[] {
    const visible = scope.visible();
    const reads = visible.map((v) => ({ v, name: v.name, type: v.type, read: this.reader(v) }));
    const names = this.indexNames;
    const snap = (env: Env) => {
      const out: TraceVar[] = reads.map((r) => {
        const value = r.read(env);
        if (r.v.vt) {
          const tv = objTraceVar(r.name, value, r.v.vt);
          const cells = vectorCells(value, r.v.vt);
          return cells ? { ...tv, array: cells } : tv;
        }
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
    // the raw values, in the same order (record() matches a vector access to its variable)
    return Object.assign(snap, { raw: (env: Env) => reads.map((r) => r.read(env)) });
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
    if (RT.vecAccess.length) {
      const values = snapValues(snap, env);
      for (const acc of RT.vecAccess) {
        const k = values.findIndex((x) => x === acc.vec);
        const target = k >= 0 ? vars[k]?.array : undefined;
        const list = target ? (acc.write ? target.write : target.read) : null;
        if (list && !list.some(([, c]) => c === acc.index)) list.push([0, acc.index]);
      }
      RT.vecAccess.length = 0;
    }
    trace.push({ line, code, detail, vars, output: RT.out.join(''), depth: RT.depth });
  }

  // ----- program -----

  compileProgram(): { top: (env: Env) => void; globalsCount: () => number } {
    // A function the student writes may reuse a built-in name (like pow): theirs wins (call() checks it first).
    // Signatures first, so functions can call each other (and themselves) in any order.
    for (const f of this.program.functions) {
      // a container by reference is a pointer (8 B); a copy counts its elements as the container's own memory
      const paramBytes = f.params.reduce((sum, p) => sum + (p.stl ? (p.ref ? POINTER_BYTES : 0) : p.dims ? POINTER_BYTES : TYPE_BYTES[p.type]), 0);
      this.fns.set(f.name, { decl: f, nSlots: 0, paramSlots: [], byValueSlots: [], paramBytes, body: () => NORMAL });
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
    const ctx: FnCtx = { name: f.name, returnType: f.returnType, nSlots: 0, returnStl: f.returnStl ?? null, returned: returnedNames(f), start: f.start, className: f.className ?? null };
    const saved = this.fn;
    this.fn = ctx;
    const scope = new Scope(this.globalScope);
    scope.params = f.name.replace(/^\w+::/, '');
    const byValueSlots: number[] = [];
    const paramSlots = f.params.map((p) => {
      if (p.stl) {
        const v = this.declare(scope, p.name, 'int', f.line, 0, p.stl);
        if (!p.ref && p.stl.k !== 'class') byValueSlots.push(v.slot);
        return v.slot;
      }
      return this.declare(scope, p.name, p.type, f.line, p.dims?.length ?? 0).slot;
    });
    this.lastStatement = f.body.body.at(-1) ?? null;
    const inner = this.block(f.body, scope);
    // a void function that reaches its last line: "max ends (last line). Back to line 14."
    const endLine = f.line + (this.program.source.slice(f.start, f.end).match(/\n/g)?.length ?? 0);
    const snapEnd = this.snapshot(scope);
    const plainName = f.name.replace(/^\w+::/, '');
    const body: (env: Env) => Signal =
      f.returnType === 'void' && !f.returnStl
        ? (env) => {
            const sig = inner(env);
            if (sig !== RETURN && RT.trace && RT.callSites.length > 0) {
              const site = RT.callSites[RT.callSites.length - 1];
              this.record(endLine, '}', snapEnd, env, { kind: 'return', value: null, fn: plainName, end: true, callLine: site?.line ?? null, callText: site?.text ?? null });
            }
            return sig;
          }
        : inner;
    this.fn = saved;
    const compiled = this.fns.get(f.name) as CompiledFn;
    compiled.endLine = endLine;
    compiled.nSlots = ctx.nSlots;
    compiled.paramSlots = paramSlots;
    compiled.byValueSlots = byValueSlots;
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
    const containers = this.fn === null ? [] : scope.order.filter((v) => v.vt && v.vt.k !== 'iter' && v.vt.k !== 'cmp' && v.vt.k !== 'class').map((v) => v.slot);
    const withArrays = arrays.length ? releaseArrays(arrays, run) : run;
    return withMemory(this.fn === null ? 0 : scopeBytes(scope), containers.length ? releaseContainers(containers, withArrays) : withArrays);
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
        const printing = e.ty === 'stream' || (s.expr.kind === 'call' && (s.expr.name === 'print' || s.expr.name === 'printf'));
        // `sum(30, 40);`: the returned value is dropped (rule 5: not an error)
        const callee = s.expr.kind === 'call' ? this.fns.get(s.expr.name) : undefined;
        if (callee && (callee.decl.returnType !== 'void' || callee.decl.returnStl)) {
          return (env) => {
            const at0 = RT.trace?.length ?? 0;
            ev(env);
            const lastEv = RT.trace?.[RT.trace.length - 1];
            if (lastEv && (RT.trace?.length ?? 0) > at0 && lastEv.detail.kind === 'return' && lastEv.depth === RT.depth + 1) lastEv.detail.dropped = true;
            return NORMAL;
          };
        }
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
      case 'foreach':
        return this.foreach(s, scope);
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
      if (s.stl || s.auto) return this.objDecl(s, d, scope);
      if (d.dims) return this.arrayDecl(s, d, scope);
      const init = d.init ? this.expr(d.init, scope) : null;
      if (init && !numeric(init.ty)) throw this.badValue(init, d.line, 'store');
      // declare AFTER compiling the initializer: `int x = x;` refers to an outer x
      const info = this.declare(scope, d.name, s.type, d.line, 0, undefined, d.init ? this.text(d.init) : null);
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
    const plain = fn.name.replace(/^\w+::/, '');
    const last = this.lastStatement === s;
    if (!s.value) {
      if (fn.returnType !== 'void' && !fn.returnStl) throw this.error('type', s.line, `\`${fn.name}\` must return a value (it returns ${typeName(fn.returnType)})`);
      return (env) => {
        RT.ret = undefined;
        if (RT.trace) {
          const site = RT.callSites[RT.callSites.length - 1];
          this.record(s.line, 'return', snap, env, { kind: 'return', value: null, fn: plain, early: !last, callLine: site?.line ?? null, callText: site?.text ?? null });
        }
        return RETURN;
      };
    }
    if (fn.returnStl) return this.returnObj(s, s.value, fn, scope, snap);
    if (fn.returnType === 'void') {
      // `return 5;` in a void function: C (gcc) only warns and ignores the value; C++ is an error
      if (this.program.lang === 'c') {
        const text = at(s.line, null, `'return' with a value, in function returning void: ${plain} is void, so the value is ignored (gcc only warns; in C++ this is an error).`);
        return (env) => {
          warn(text);
          RT.ret = undefined;
          if (RT.trace) {
            const site = RT.callSites[RT.callSites.length - 1];
            this.record(s.line, this.text(s), snap, env, { kind: 'return', value: null, fn: plain, early: !last, callLine: site?.line ?? null, callText: site?.text ?? null });
          }
          return RETURN;
        };
      }
      const err = this.error('type', s.line, `\`${plain}\` is void, so it can't return a value (rule 6: void means it returns nothing). Remove the value: \`return;\``);
      err.compiler = "g++ says: return-statement with a value, in function returning 'void'";
      throw err;
    }
    const e = this.expr(s.value, scope);
    if (!numeric(e.ty)) throw this.badValue(e, s.line);
    const convert = converter(e.ty, fn.returnType, s.line);
    const ev = e.ev;
    const type = fn.returnType;
    const code = this.text(s);
    return (env) => {
      RT.ret = convert(ev(env));
      if (RT.trace) {
        const site = RT.callSites[RT.callSites.length - 1];
        this.record(s.line, code, snap, env, { kind: 'return', value: showResult(RT.ret, type as RuntimeType), fn: plain, callLine: site?.line ?? null, callText: site?.text ?? null });
      }
      return RETURN;
    };
  }

  /** The statement a function ends with (a `return;` there is not an early exit). */
  private lastStatement: Stmt | null = null;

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
    const recordRun = (env: Env, startCount: number, values: string[], end?: string) => {
      if (!readParent) return;
      info.runCount++;
      const start = parent ? (RT.loopStarts[parent.info.id] ?? 0) : 0;
      if (info.runs.length < KEPT_RUNS) info.runs.push({ outer: formatValue(readParent(env), parentType), count: (RT.loopIters[id] ?? 0) - startCount, values: values.slice(0, 6), allValues: values, ...(end !== undefined ? { end } : {}), start });
    };
    const isDo = s.kind === 'dowhile';
    const bytes = this.fn === null ? 0 : scopeBytes(scope); // the for's own variables (int i)

    return withMemory(bytes, (env) => {
      RT.loopStarts[id] = (RT.loopStarts[id] ?? 0) + 1;
      if (init) init(env);
      const startCount = RT.loopIters[id] ?? 0;
      const values: string[] = [];
      let end: string | undefined;
      let first = true;
      for (;;) {
        if (cond && !(isDo && first)) {
          const c = cond(env);
          if (traced && RT.trace) traced(env, c);
          if (!c) {
            if (readParent && readOwn) end = formatValue(readOwn(env), ownType);
            break;
          }
        }
        first = false;
        if (readParent && readOwn && values.length < 64) values.push(formatValue(readOwn(env), ownType));
        tick();
        const sig = body(env);
        if (sig === BREAK) break;
        if (sig === RETURN) {
          recordRun(env, startCount, values);
          return RETURN;
        }
        if (update) update(env);
      }
      recordRun(env, startCount, values, end);
      return NORMAL;
    });
  }

  /** "arr[2] = 9" for the trace (the cell already read without error when this runs). */
  private cellText(x: Expr & { kind: 'index' }, scope: Scope): (env: Env) => string {
    if (this.isContainerIndex(x, scope)) {
      // v[i] / m[k]: read without changing anything (a map's [ ] would add a missing key)
      const obj = this.expr(x.array, scope);
      const idx = this.expr(x.index, scope);
      const ct = this.container(obj);
      const oe = obj.ev;
      const ie = idx.ev;
      const name = this.text(x.array);
      return (env) => {
        const c = oe(env) as Container;
        const k = ie(env);
        const v = c.t === 'vec' ? c.data[Number(k)] : c.t === 'map' ? c.m.get(STL.norm(k))?.b : undefined;
        const elemT = ct.k === 'vector' ? ct.of : ct.k === 'map' || ct.k === 'umap' ? ct.val : 'int';
        return `${name}[${typeof k === 'bigint' || typeof k === 'number' ? String(k) : '…'}] = ${STL.valueText(v, elemT, 4)}`;
      };
    }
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
      const err = this.error('type', line, `${this.program.source.slice(e.node.start, e.node.end)} returns nothing (void), so there is ${what}. Rule 7: you cannot store or print a call to a void function.`);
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
        if (v.vt) return { ty: 'obj', vt: v.vt, ev: this.reader(v), pure: true, node: e, place: { get: this.reader(v), set: this.writer(v) } };
        return { ty: v.type, ev: this.reader(v), pure: true, node: e, place: { get: this.reader(v), set: this.writer(v) } };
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
      case 'member':
        return this.member(e, scope);
      case 'method':
        return this.method(e, scope);
      case 'deref':
        return this.deref(e, scope);
      case 'list':
        throw this.error('type', e.line, `a { } list needs to know its type here: write the type, like vector<int>{${e.items.map((x) => this.text(x)).join(', ')}}`);
      case 'construct':
        return this.construct(e, scope);
      case 'lambda':
        return this.lambda(e, scope);
      case 'index': {
        if (this.isContainerIndex(e, scope)) return this.containerIndex(e, scope);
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
    if (e.op === '<<' && l.ty === 'stream') throw this.error('type', e.line, `\`${this.text(e.right)}\` can't be printed with cout: print its parts (like .first and .second, or each element in a loop)`);
    if (e.op === '<<' || e.op === '>>') {
      if (e.left.kind === 'var' && e.left.name === 'cin') throw unsupported('input (cin)', e.line);
      throw unsupported('bit shifts (<< and >>) outside cout', e.line);
    }
    const r = this.expr(e.right, scope);
    if (l.ty === 'obj' || r.ty === 'obj') return this.objBinary(e, l, r);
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
    const f0 = this.arith(e.op, ty, e.line, e.sem);
    // `v.size() - 1`: size() is unsigned in C++, so on an empty vector this wraps around (docs/STL_V4.md)
    const sizeMinus = e.op === '-' && e.left.kind === 'method' && e.left.name === 'size' ? at(e.line, null, `\`${this.text(e)}\`: size() is unsigned in C++, so when \`${this.text(e.left)}\` is smaller than ${this.text(e.right)} this wraps around to a huge number (18446744073709551615 for -1), not a negative one. Check that it isn't empty first, or write \`(int)${this.text(e.left)} - ${this.text(e.right)}\`.`) : null;
    const f = sizeMinus
      ? (a: unknown, b: unknown) => {
          const r0 = f0(a, b);
          if ((typeof r0 === 'bigint' ? r0 < 0n : (r0 as number) < 0)) warn(sizeMinus);
          return r0;
        }
      : f0;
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
    if (e.target.kind === 'index' && !this.isContainerIndex(e.target, scope)) return this.assignCell(e, e.target, scope);
    if (e.target.kind !== 'var' || scope.lookup(e.target.name)?.vt) return this.assignPlace(e, scope);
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
    if (e.target.kind === 'index' && !this.isContainerIndex(e.target, scope)) return this.incdecCell(e, e.target, scope);
    if (e.target.kind !== 'var' || scope.lookup(e.target.name)?.vt) return this.incdecPlace(e, scope);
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
      // printf / scanf: C's stdio, which C++ accepts too (<cstdio>, <stdio.h>)
      if (e.name === 'printf') return this.printf(e, scope);
      if (e.name === 'scanf' || e.name === '__cin') return this.readInput(e, scope);
      if (e.name === '__input') return this.inputValue(e, scope);
      if (e.name === '__sizeof') return this.sizeofValue(e, scope);
    }
    const userFn = this.fns.get(e.name);
    if (!userFn && this.program.lang === 'cpp' && LIBRARY.has(e.name)) return this.library(e, scope);
    // a { } list argument takes the parameter's type (f({3, 1, 2})); a lambda only makes sense for sort
    const args = e.args.map((a, k) => (a.kind === 'list' ? this.listArg(a, userFn?.decl.params[k], e.name, scope) : this.expr(a, scope)));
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

  /** sizeof(x): the bytes of a variable (an array: its elements × the element's size), like g++ on 64-bit. */
  private sizeofValue(e: Expr & { kind: 'call' }, scope: Scope): CExpr {
    const arg = e.args[0] as Expr;
    if (arg.kind === 'var') {
      const v = scope.lookup(arg.name);
      if (v && v.dims > 0) {
        const read = this.reader(v);
        const each = TYPE_BYTES[v.type];
        return { ty: 'int', ev: (env) => ((read(env) as ArrayValue).data.length * each) | 0, pure: true, node: e };
      }
      if (v?.vt) return { ty: 'int', ev: () => 24, pure: true, node: e };
    }
    const c = this.expr(arg, scope);
    const bytes = TYPE_BYTES[this.num(c) as TypeName];
    return { ty: 'int', ev: () => bytes, pure: true, node: e };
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

  // ---------- v4-stl (docs/STL_V4.md) ----------

  private objType(c: CExpr, what: string): ObjT {
    if (c.ty !== 'obj' || !c.vt) throw this.error('type', c.node.line, `\`${this.text(c.node)}\` is not ${what}`);
    return c.vt;
  }

  private container(c: CExpr): StlType & { k: 'vector' | 'map' | 'umap' | 'set' | 'uset' } {
    const t = this.objType(c, 'a container');
    if (t.k === 'vector' || t.k === 'map' || t.k === 'umap' || t.k === 'set' || t.k === 'uset') return t;
    throw this.error('type', c.node.line, `\`${this.text(c.node)}\` is not a container`);
  }

  /** The result of reading a value of type `t` (a number, or an object). */
  private typed(t: ValType, ev: (env: Env) => unknown, node: Expr, place?: Place, temp = false): CExpr {
    if (isStl(t)) return { ty: 'obj', vt: t, ev, pure: false, node, ...(place ? { place } : {}), ...(temp ? { temp } : {}) };
    if (t === 'void') return { ty: 'void', ev, pure: false, node };
    return { ty: t as RuntimeType, ev, pure: false, node, ...(place ? { place } : {}) };
  }

  /** A trace event for a container operation (the pictures animate these). */
  private opEvent(line: number, code: string, scope: Scope, name: string): (env: Env, detail: ContainerOp) => void {
    const snap = this.snapshot(scope);
    return (env, detail) => {
      if (RT.trace) this.record(line, code, snap, env, { kind: 'container', name, op: detail.op, detail });
    };
  }

  /**
   * An expression as a value of type `want` that the receiver can keep: a { } list is built, a
   * container that already belongs to a variable is copied (C++ value semantics: O(size)), a new
   * one (a call's result) is moved.
   */
  private valueAs(e: Expr, want: ValType, scope: Scope, line: number): (env: Env) => unknown {
    if (e.kind === 'list') return this.listValue(e, want, scope, line);
    if (!isStl(want)) {
      const c = this.expr(e, scope);
      const conv = converter(this.num(c), want as RuntimeType, line);
      const ev = c.ev;
      return (env) => conv(ev(env));
    }
    const c = this.expr(e, scope);
    const have = this.objType(c, `a ${valTypeText(want)}`);
    if (have.k !== want.k) throw this.error('type', line, `\`${this.text(e)}\` is a ${objTypeText(have)}, but a ${valTypeText(want)} is needed here`);
    const ev = c.ev;
    if (c.temp) return ev;
    return (env) => {
      const v = ev(env);
      RT.libWork += STL.sizeOf(v);
      return STL.copy(v);
    };
  }

  /** `{1, 2, 3}` as a vector / set, `{a, b}` as a pair, `{{1, 2}, {3, 4}}` as a vector of vectors or a map. */
  private listValue(e: Expr & { kind: 'list' }, want: ValType, scope: Scope, line: number): (env: Env) => unknown {
    if (!isStl(want)) {
      if (e.items.length !== 1) throw this.error('type', line, `{ } with ${e.items.length} values can't be one ${typeName(want as TypeName)}`);
      return this.valueAs(e.items[0] as Expr, want, scope, line);
    }
    switch (want.k) {
      case 'pair': {
        if (e.items.length !== 2) throw this.error('type', line, `a pair needs 2 values in { }, not ${e.items.length}`);
        const a = this.valueAs(e.items[0] as Expr, want.a, scope, line);
        const b = this.valueAs(e.items[1] as Expr, want.b, scope, line);
        return (env) => ({ t: 'pair', a: a(env), b: b(env) }) satisfies PairV;
      }
      case 'vector': {
        const items = e.items.map((x) => this.valueAs(x, want.of, scope, line));
        return (env) => {
          const c = STL.make(want) as VecV;
          c.data = items.map((f) => f(env));
          c.cap = c.data.length;
          STL.grow(c, c.data.length);
          RT.libWork += c.data.length;
          return c;
        };
      }
      case 'set':
      case 'uset': {
        const items = e.items.map((x) => this.valueAs(x, want.key, scope, line));
        return (env) => {
          const c = STL.make(want) as SetV;
          for (const f of items) setInsert(c, f(env));
          RT.libWork += items.length;
          return c;
        };
      }
      case 'map':
      case 'umap': {
        const pairT: StlType = { k: 'pair', a: want.key, b: want.val };
        const items = e.items.map((x) => this.valueAs(x, pairT, scope, line));
        return (env) => {
          const c = STL.make(want) as MapV;
          for (const f of items) {
            const p = f(env) as PairV;
            mapEntry(c, p.a, () => p.b);
          }
          RT.libWork += items.length;
          return c;
        };
      }
      default:
        throw this.error('type', line, `a ${valTypeText(want)} can't be made from { }`);
    }
  }

  /** A { } list passed to a function: it becomes the parameter's type. */
  private listArg(a: Expr & { kind: 'list' }, p: Param | undefined, fname: string, scope: Scope): CExpr {
    if (!p) throw this.error('type', a.line, `\`${fname}\` doesn't take a { } list here`);
    const want: ValType = p.stl ?? p.type;
    const ev = this.listValue(a, want, scope, a.line);
    return isStl(want) ? { ty: 'obj', vt: want, ev, pure: false, node: a, temp: true } : { ty: want as RuntimeType, ev, pure: false, node: a };
  }

  /** `vector<int> v;`, `vector<int> v(n, 0)`, `unordered_set<int> s(a.begin(), a.end())`, `auto it = m.find(x)`, `Solution s;` */
  private objDecl(s: Stmt & { kind: 'decl' }, d: Declarator, scope: Scope): (env: Env) => void {
    const line = d.line;
    const global = this.fn === null;
    const code = this.text(d);
    const name = d.name;
    // the entry function's returned local (`return res;`) is its output, not auxiliary memory
    const isOutput = !global && (this.fn?.returned?.has(name) ?? false);
    let build: (env: Env) => unknown;
    let vt: ObjT;
    if (s.auto) {
      if (!d.init) throw this.error('syntax', line, `\`auto ${name}\` needs a value`);
      const c = this.expr(d.init, scope);
      if (c.ty !== 'obj') {
        if (s.ref) throw unsupported('a reference to a number (auto&): use a normal variable', line);
        const ty = this.num(c);
        const info = this.declare(scope, name, ty, line);
        const write = this.writer(info);
        const ev = c.ev;
        const snap = this.snapshot(scope);
        return (env) => {
          const value = ev(env);
          write(env, value);
          if (RT.trace) this.record(line, code, snap, env, { kind: 'declare', name, value: formatValue(value, ty), initialized: true });
        };
      }
      vt = c.vt as ObjT;
      const ev = c.ev;
      build = c.temp || s.ref || vt.k === 'cmp' ? ev : (env) => {
        const v = ev(env);
        if (vt.k !== 'iter') RT.libWork += STL.sizeOf(v);
        return STL.copy(v);
      };
    } else {
      const stl = s.stl as StlType;
      vt = stl;
      if (stl.k === 'class') build = () => STL.make(stl);
      else if (d.ctor) build = this.ctorValue(stl, d.ctor, scope, line);
      else if (d.list) build = this.listValue({ ...d, kind: 'list', items: d.list }, stl, scope, line);
      else if (d.init) build = this.valueAs(d.init, stl, scope, line);
      else build = () => STL.make(stl);
    }
    const info = this.declare(scope, name, 'int', line, 0, vt);
    const write = this.writer(info);
    const snap = this.snapshot(scope);
    const fnName = this.fn?.name ?? null;
    return (env) => {
      const counted = !global && !(isOutput && RT.depth === 1 && fnName === RT.entryName);
      const saved = STL.memHook.counting;
      STL.memHook.counting = counted;
      let value: unknown;
      try {
        value = build(env);
      } finally {
        STL.memHook.counting = saved;
      }
      if (!counted) STL.release(value);
      write(env, value);
      if (RT.trace) this.record(line, code, snap, env, { kind: 'declare', name, value: objText(value, vt), initialized: true });
    };
  }

  /** `(n)`, `(n, x)`, `(first, last)`, `(other)` after a container's name or type. */
  private ctorValue(t: StlType, args: Expr[], scope: Scope, line: number): (env: Env) => unknown {
    if (t.k === 'pair') {
      if (args.length !== 2) throw this.error('type', line, 'a pair needs 2 values');
      return this.listValue({ ...(args[0] as Expr), kind: 'list', items: args }, t, scope, line);
    }
    if (t.k === 'class') throw this.error('type', line, `\`${t.name}\` takes no values`);
    // (first, last): a copy of a range
    if (args.length === 2) {
      const first = this.expr(args[0] as Expr, scope);
      if (first.ty === 'obj' && first.vt?.k === 'iter' || (first.ty === 'array')) {
        const range = this.rangeArgs(args[0] as Expr, args[1] as Expr, scope, line);
        return (env) => {
          const r = range(env);
          const values = r.data.slice(r.from, r.to);
          const c = STL.make(t) as Container;
          fillFrom(c, values);
          // a set / map sorts what it gets: N log N; a vector copies: N
          RT.libWork += t.k === 'set' || t.k === 'map' ? nLogN(values.length) : values.length;
          return c;
        };
      }
    }
    if (t.k !== 'vector') {
      if (args.length === 1) return this.valueAs(args[0] as Expr, t, scope, line);
      throw this.error('type', line, `a ${valTypeText(t)} is made empty, from { } values, or from a range (first, last)`);
    }
    if (args.length === 1) {
      const a = this.expr(args[0] as Expr, scope);
      if (a.ty === 'obj') return this.valueAs(args[0] as Expr, t, scope, line);
    }
    if (args.length < 1 || args.length > 2) throw this.error('type', line, `vector(…) takes a size, or a size and a value`);
    const n = this.expr(args[0] as Expr, scope);
    const nConv = converter(this.num(n), 'll', line);
    const nEv = n.ev;
    const fill = args[1] ? this.valueAs(args[1], t.of, scope, line) : () => STL.zeroOf(t.of);
    const deep = isStl(t.of);
    return (env) => {
      const count = Number(nConv(nEv(env)) as bigint);
      if (count < 0) throw new PlaygroundError('runtime', at(line, null, `a vector can't have ${count} elements`), line);
      if (count > MAX_ARRAY_ELEMENTS) throw new PlaygroundError('runtime', at(line, null, `vector too big for the playground (${withCommas(count)} elements; the limit is ${withCommas(MAX_ARRAY_ELEMENTS)})`), line);
      const c = STL.make(t) as VecV;
      const x = fill(env);
      c.data = new Array<unknown>(count);
      for (let k = 0; k < count; k++) c.data[k] = deep && k > 0 ? STL.copy(x) : x;
      c.cap = count;
      STL.grow(c, count);
      RT.libWork += count;
      return c;
    };
  }

  private returnObj(s: Stmt & { kind: 'return' }, value: Expr, fn: FnCtx, scope: Scope, snap: (env: Env) => TraceVar[]): (env: Env) => Signal {
    const t = fn.returnStl as StlType;
    // returning a local container moves it (no copy); a reference parameter is copied
    const local = value.kind === 'var' ? scope.lookup(value.name) : undefined;
    const moves = local !== undefined && !local.global && local.vt !== undefined && !this.refParams.has(local);
    const ev = moves ? this.reader(local as VarInfo) : this.valueAs(value, t, scope, s.line);
    const code = this.text(s);
    const fnName = fn.name;
    return (env) => {
      const entry = RT.depth === 1 && fnName === RT.entryName;
      const saved = STL.memHook.counting;
      if (entry) STL.memHook.counting = false; // made for the return: the output, not auxiliary
      try {
        RT.ret = ev(env);
      } finally {
        STL.memHook.counting = saved;
      }
      if (entry) STL.release(RT.ret);
      if (RT.trace) this.record(s.line, code, snap, env, { kind: 'return', value: objText(RT.ret, t), fn: fnName });
      return RETURN;
    };
  }

  /** Reference parameters (`vector<int>& a`): returning one copies it. */
  private readonly refParams = new WeakSet<VarInfo>();

  /** A container argument: by reference (the same container) or by value (a copy: O(size) time and memory). */
  private objParam(a: CExpr, p: Param, fname: string, line: number, scope: Scope): { ev: (env: Env) => unknown; convert: (x: unknown) => unknown; type: RuntimeType; isArray: boolean; vt: ObjT } {
    void scope;
    const want = p.stl as StlType;
    if (a.ty === 'array') throw this.error('type', line, `\`${fname}\` needs a ${valTypeText(want)} for \`${p.name}\`, but \`${this.text(a.node)}\` is an array (write vector<${a.arr ? typeName(a.arr.type) : 'int'}> instead)`);
    const have = this.objType(a, `a ${valTypeText(want)}`);
    if (have.k !== want.k) throw this.error('type', line, `\`${fname}\` needs a ${valTypeText(want)} for \`${p.name}\`, but \`${this.text(a.node)}\` is a ${objTypeText(have)}`);
    const ev = a.ev;
    const id = (x: unknown) => x;
    if (p.ref || a.temp) return { ev, convert: id, type: 'int', isArray: false, vt: want };
    return {
      ev: (env) => {
        const v = ev(env);
        RT.libWork += STL.sizeOf(v);
        return STL.copy(v);
      },
      convert: id,
      type: 'int',
      isArray: false,
      vt: want,
    };
  }

  /** `for (int x : v)`, `for (auto& p : m)`: a loop over the elements (each round counts like a loop body). */
  private foreach(s: Stmt & { kind: 'foreach' }, outerScope: Scope): (env: Env) => Signal {
    const scope = new Scope(outerScope);
    const line = s.line;
    // for (int x : {3, 1, 2}): a list of values
    if (s.range.kind === 'list') {
      const first = s.range.items[0];
      const ft = first ? this.expr(first, outerScope).ty : 'int';
      if (!s.stl && !numeric(ft)) throw this.error('type', line, `the values in { } must be numbers here`);
      const t: ValType = s.stl ?? (s.auto ? (ft as RuntimeType) : s.type);
      return this.foreach({ ...s, range: { ...s.range, kind: 'construct', type: { k: 'vector', of: t }, args: [s.range] } }, outerScope);
    }
    const range = this.expr(s.range, outerScope);
    let elemT: ValType;
    let unordered = false;
    let getItems: (env: Env) => { items: unknown[]; vec: unknown[] | null };
    if (range.ty === 'array') {
      if ((range.arr?.dims ?? 0) !== 1) throw unsupported('range-for over a 2D array', line);
      elemT = (range.arr as VarInfo).type;
      const ev = range.ev;
      getItems = (env) => {
        const a = ev(env) as ArrayValue;
        return { items: a.data, vec: a.data };
      };
    } else {
      const ct = this.container(range);
      elemT = STL.elementType(ct) as ValType;
      unordered = ct.k === 'umap' || ct.k === 'uset';
      const ev = range.ev;
      getItems = (env) => {
        const c = ev(env) as Container;
        if (c.t === 'vec') return { items: c.data, vec: c.data };
        return { items: c.t === 'map' ? [...STL.ordered(c)] : [...STL.ordered(c)], vec: null };
      };
    }
    if (!s.auto && isStl(elemT) !== (s.stl !== undefined)) throw this.error('type', line, `the elements of \`${this.text(s.range)}\` are ${isStl(elemT) ? valTypeText(elemT) : typeName(elemT as TypeName)}, not ${s.stl ? valTypeText(s.stl) : typeName(s.type)}`);
    const scalar = !isStl(elemT);
    const varType: RuntimeType = scalar ? (s.auto ? (elemT as RuntimeType) : (s.type as RuntimeType)) : 'int';
    const info = scalar ? this.declare(scope, s.name, varType, line) : this.declare(scope, s.name, 'int', line, 0, elemT as StlType);
    const write = this.writer(info);
    const read = this.reader(info);
    const conv = scalar ? converter(elemT as RuntimeType, varType, line) : (x: unknown) => x;
    const back = scalar ? converter(varType, elemT as RuntimeType, line) : (x: unknown) => x;
    const loopInfo: LoopInfo = {
      id: this.loops.length, line, header: s.header.replace(/\s+/g, ' ').replace(/\( /g, '(').trim(), total: 0,
      parentLine: this.loopStack.at(-1)?.info.line ?? null, outerVar: this.loopStack.at(-1)?.variable?.name ?? null, ownVar: s.name, runs: [], runCount: 0,
    };
    this.loops.push(loopInfo);
    this.loopStack.push({ info: loopInfo, variable: scalar ? info : null });
    const body = this.body(s.body, scope);
    this.loopStack.pop();
    const id = loopInfo.id;
    const snap = this.snapshot(scope);
    const ref = s.ref;
    const copies = !ref && !scalar;
    const code = s.name;
    const orderNote = unordered ? `The order of an ${this.text(s.range) ? `unordered container (${this.text(s.range)})` : 'unordered container'} is not fixed: a real compiler may print these in a different order.` : null;
    const bytes = this.fn === null ? 0 : scopeBytes(scope);
    return withMemory(bytes, (env) => {
      RT.loopStarts[id] = (RT.loopStarts[id] ?? 0) + 1;
      const { items, vec } = getItems(env);
      const n = items.length;
      const before = RT.outLen;
      for (let k = 0; k < n; k++) {
        RT.loopIters[id] = (RT.loopIters[id] ?? 0) + 1;
        if (++RT.totalIters > RT.runawayAt) throw new PlaygroundError('runaway', `Stopped after ${withCommas(RT.runawayAt)} loop iterations (Line ${line}).`, line);
        if (RT.totalIters + RT.calls + RT.libWork > RT.maxWork) throw new PlaygroundError('limit', 'Stopped: too much work for this measurement.', line);
        const item = items[k];
        write(env, copies ? STL.copy(item) : conv(item));
        if (RT.trace) this.record(line, code, snap, env, { kind: 'declare', name: s.name, value: scalar ? formatValue(read(env), varType) : objText(read(env), elemT as StlType), initialized: true });
        const sig = body(env);
        if (ref && scalar && vec) vec[k] = back(read(env));
        if (copies) STL.release(read(env));
        if (sig === BREAK) break;
        if (sig === RETURN) return RETURN;
      }
      if (orderNote && RT.outLen > before) warn(orderNote);
      return NORMAL;
    });
  }

  /** A[i] where A is a container (v[i], g[i][j], m[key]), not a C array. */
  private isContainerIndex(e: Expr & { kind: 'index' }, scope: Scope): boolean {
    let base: Expr = e;
    while (base.kind === 'index') base = base.array;
    if (base.kind !== 'var') return true;
    return scope.lookup(base.name)?.vt !== undefined;
  }

  private containerIndex(e: Expr & { kind: 'index' }, scope: Scope): CExpr {
    const obj = this.expr(e.array, scope);
    const ct = this.container(obj);
    const line = e.line;
    const objEv = obj.ev;
    if (ct.k === 'vector') {
      const idx = this.expr(e.index, scope);
      const it = this.num(idx);
      if (it === 'double') throw this.error('type', line, `an index must be a whole number: \`${this.text(e.index)}\``);
      const iConv = it === 'll' ? (x: unknown) => Number(x as bigint) : (x: unknown) => (typeof x === 'boolean' ? (x ? 1 : 0) : (x as number));
      const iEv = idx.ev;
      const name = this.text(e.array);
      // Part 30: `height[left]` → left points into height (as for arrays)
      if (e.array.kind === 'var' && e.index.kind === 'var') {
        const v = scope.lookup(e.array.name);
        if (v) {
          const set = this.indexNames.get(v) ?? new Set<string>();
          set.add(e.index.name);
          this.indexNames.set(v, set);
        }
      }
      const cell = (env: Env): [VecV, number] => {
        const c = objEv(env) as VecV;
        const i = iConv(iEv(env));
        if (i < 0 || i >= c.data.length) throw new PlaygroundError('runtime', at(line, null, `\`${name}[${i}]\` is out of range: ${name} has ${withCommas(c.data.length)} element${c.data.length === 1 ? '' : 's'}${c.data.length ? ` (indexes 0 … ${c.data.length - 1})` : ''}.`), line);
        return [c, i];
      };
      const place: Place = {
        get: (env) => {
          const [c, i] = cell(env);
          if (RT.trace) RT.vecAccess.push({ vec: c, index: i, write: false });
          return c.data[i];
        },
        set: (env, v) => {
          const [c, i] = cell(env);
          if (RT.trace) RT.vecAccess.push({ vec: c, index: i, write: true });
          c.data[i] = v;
        },
      };
      const r = this.typed(ct.of, place.get, e, place);
      r.pure = obj.pure && idx.pure;
      return r;
    }
    if (ct.k === 'map' || ct.k === 'umap') {
      const key = this.valueAs(e.index, ct.key, scope, line);
      const hash = ct.k === 'umap';
      const opEv = this.opEvent(line, this.text(e), scope, this.text(e.array));
      const entry = (env: Env): PairV => {
        const c = objEv(env) as MapV;
        const k = key(env);
        RT.libWork += opCost(c);
        const had = c.m.has(STL.norm(k));
        const p = mapEntry(c, k, () => STL.zeroOf(ct.val));
        if (RT.trace) opEv(env, hash ? { op: 'hash', key: STL.valueText(k, ct.key), bucket: bucketOf(STL.norm(k), bucketCount(c.m.size)), found: had, action: had ? 'update' : 'insert' } : { op: 'tree', key: STL.valueText(k, ct.key), found: had, action: had ? 'update' : 'insert' });
        return p;
      };
      const place: Place = { get: (env) => entry(env).b, set: (env, v) => (entry(env).b = v) };
      return this.typed(ct.val, place.get, e, place);
    }
    throw this.error('type', line, `\`${this.text(e.array)}\` is a ${valTypeText(ct)}: it has no [ ] (use find or count)`);
  }

  /** `p.first`, `it->second` */
  private member(e: Expr & { kind: 'member' }, scope: Scope): CExpr {
    const line = e.line;
    const obj = e.arrow ? this.deref({ ...e, kind: 'deref', arg: e.obj }, scope) : this.expr(e.obj, scope);
    const t = this.objType(obj, 'a pair');
    if (t.k !== 'pair') throw this.error('type', line, `\`${this.text(e.obj)}\` is a ${objTypeText(t)}: it has no .${e.name}${t.k === 'vector' || t.k === 'map' || t.k === 'umap' || t.k === 'set' || t.k === 'uset' ? ` (did you mean .${e.name}()?)` : ''}`);
    if (e.name !== 'first' && e.name !== 'second') throw this.error('name', line, `a pair has .first and .second, not .${e.name}`);
    const first = e.name === 'first';
    const ev = obj.ev;
    const place: Place = {
      get: (env) => {
        const p = ev(env) as PairV;
        return first ? p.a : p.b;
      },
      set: (env, v) => {
        const p = ev(env) as PairV;
        if (first) p.a = v;
        else p.b = v;
      },
    };
    const r = this.typed(first ? t.a : t.b, place.get, e, place);
    r.pure = obj.pure;
    return r;
  }

  /** `*it`: the element an iterator points at. */
  private deref(e: Expr & { kind: 'deref' }, scope: Scope): CExpr {
    const line = e.line;
    const it = this.expr(e.arg, scope);
    const t = this.objType(it, 'an iterator (only iterators can be used with *)');
    if (t.k !== 'iter') throw this.error('type', line, `\`${this.text(e.arg)}\` is not an iterator: * only works on iterators like v.begin() or min_element(…)`);
    const ct = t.of;
    const ev = it.ev;
    const name = this.text(e.arg);
    const target = (env: Env): { c: Container; i: number; key: unknown } => {
      const x = ev(env) as IterV;
      if (x.c.t === 'vec' ? x.i < 0 || x.i >= x.c.data.length : x.key === STL.END) throw new PlaygroundError('runtime', at(line, null, `\`*${name}\`: the iterator is at end() (past the last element), so there is nothing there`), line);
      return { c: x.c, i: x.i, key: x.key };
    };
    if (ct.k === 'vector') {
      const place: Place = {
        get: (env) => {
          const p = target(env);
          return (p.c as VecV).data[p.i];
        },
        set: (env, v) => {
          const p = target(env);
          (p.c as VecV).data[p.i] = v;
        },
      };
      return this.typed(ct.of, place.get, e, place);
    }
    if (ct.k === 'map' || ct.k === 'umap') return this.typed({ k: 'pair', a: ct.key, b: ct.val }, (env) => {
      const p = target(env);
      return (p.c as MapV).m.get(p.key);
    }, e);
    if (ct.k === 'set' || ct.k === 'uset') return this.typed(ct.key, (env) => {
      const p = target(env);
      return (p.c as SetV).m.get(p.key);
    }, e);
    throw this.error('type', line, `\`*${name}\` can't be used here`);
  }

  /** `vector<int>(…)`, `pair<int, int>(a, b)`, `greater<int>()` */
  private construct(e: Expr & { kind: 'construct' }, scope: Scope): CExpr {
    const t = e.type;
    if (t.k === 'greater' || t.k === 'less') {
      const desc = t.k === 'greater';
      return { ty: 'obj', vt: { k: 'cmp' }, ev: () => (a: unknown, b: unknown) => (desc ? STL.compare(a, b) > 0 : STL.compare(a, b) < 0), pure: true, node: e, temp: true };
    }
    const st = t as StlType;
    const arg0 = e.args[0];
    const ev = e.args.length === 1 && arg0?.kind === 'list' ? this.listValue(arg0, st, scope, e.line) : e.args.length === 0 ? () => STL.make(st) : this.ctorValue(st, e.args, scope, e.line);
    return { ty: 'obj', vt: st, ev, pure: false, node: e, temp: true };
  }

  /** A lambda (a sort comparator): it runs in the enclosing function's frame, so it can use its variables. */
  private lambda(e: Expr & { kind: 'lambda' }, scope: Scope): CExpr {
    const outer = this.fn;
    if (!outer) throw unsupported('a lambda outside a function', e.line);
    const inner = new Scope(scope);
    const ctx: FnCtx = { name: 'the comparator', returnType: 'bool', nSlots: outer.nSlots, returnStl: null, returned: new Set() };
    this.fn = ctx;
    const savedLoops = this.loopStack;
    this.loopStack = [];
    let body: (env: Env) => Signal;
    let slots: { slot: number; vt?: ObjT; conv: (x: unknown) => unknown }[];
    try {
      slots = e.params.map((p) => {
        const info = p.stl ? this.declare(inner, p.name, 'int', e.line, 0, p.stl) : this.declare(inner, p.name, p.type, e.line);
        return { slot: info.slot, conv: (x: unknown) => x };
      });
      body = this.block(e.body, inner);
    } finally {
      outer.nSlots = ctx.nSlots;
      this.fn = outer;
      this.loopStack = savedLoops;
    }
    const line = e.line;
    return {
      ty: 'obj',
      vt: { k: 'cmp' },
      ev: (env) => (a: unknown, b: unknown) => {
        RT.calls++;
        const sa = slots[0];
        const sb = slots[1];
        if (sa) env[sa.slot] = a;
        if (sb) env[sb.slot] = b;
        const saved = RT.ret;
        const sig = body(env);
        if (sig !== RETURN) throw new PlaygroundError('runtime', at(line, null, 'the comparator ended without returning true or false'), line);
        const r = RT.ret;
        RT.ret = saved;
        return typeof r === 'bigint' ? r !== 0n : Boolean(r);
      },
      pure: true,
      node: e,
      temp: true,
    };
  }

  /** Iterators (it + k, it - first, it != m.end()) and pairs / vectors (==, <). */
  private objBinary(e: Expr & { kind: 'binary' }, l: CExpr, r: CExpr): CExpr {
    const line = e.line;
    const lt = l.ty === 'obj' ? l.vt : null;
    const rt = r.ty === 'obj' ? r.vt : null;
    const le = l.ev;
    const re = r.ev;
    if (lt?.k === 'iter' && !rt && (e.op === '+' || e.op === '-')) {
      if (lt.of.k !== 'vector') throw this.error('type', line, `\`${this.text(e)}\`: only a vector's iterators can jump by a number (use ++ for a ${valTypeText(lt.of)})`);
      const conv = converter(this.num(r), 'int', line);
      const sign = e.op === '+' ? 1 : -1;
      return { ty: 'obj', vt: lt, ev: (env) => {
        const it = le(env) as IterV;
        return { ...it, i: it.i + sign * (conv(re(env)) as number) };
      }, pure: l.pure && r.pure, node: e, temp: true };
    }
    if (lt?.k === 'iter' && rt?.k === 'iter') {
      if (e.op === '-') return { ty: 'int', ev: (env) => STL.iterIndex(le(env) as IterV) - STL.iterIndex(re(env) as IterV), pure: l.pure && r.pure, node: e };
      if (e.op === '==' || e.op === '!=') {
        const eq = e.op === '==';
        return { ty: 'bool', ev: (env) => STL.equal(le(env), re(env)) === eq, pure: l.pure && r.pure, node: e };
      }
      if (['<', '<=', '>', '>='].includes(e.op)) {
        const cmp = compareFn(e.op);
        return { ty: 'bool', ev: (env) => cmp(STL.iterIndex(le(env) as IterV), STL.iterIndex(re(env) as IterV)), pure: l.pure && r.pure, node: e };
      }
    }
    if (lt && rt && lt.k === rt.k && (lt.k === 'pair' || lt.k === 'vector' || lt.k === 'map' || lt.k === 'set' || lt.k === 'umap' || lt.k === 'uset')) {
      if (e.op === '==' || e.op === '!=') {
        const eq = e.op === '==';
        return { ty: 'bool', ev: (env) => STL.equal(le(env), re(env)) === eq, pure: l.pure && r.pure, node: e };
      }
      if (['<', '<=', '>', '>='].includes(e.op) && (lt.k === 'pair' || lt.k === 'vector')) {
        const cmp = compareFn(e.op);
        return { ty: 'bool', ev: (env) => cmp(STL.compare(le(env), re(env)), 0), pure: l.pure && r.pure, node: e };
      }
    }
    const what = (c: CExpr) => (c.ty === 'obj' && c.vt ? `a ${objTypeText(c.vt)}` : `a ${String(c.ty)}`);
    throw this.error('type', line, `\`${this.text(e)}\`: ${e.op} can't be used with ${what(l)} and ${what(r)}`);
  }

  /** `v[i] = x`, `p.second += 2`, `m[k] = v`, `res.back().second = …`, `it = m.find(x)`, `v = w` */
  private assignPlace(e: Expr & { kind: 'assign' }, scope: Scope): CExpr {
    const line = e.line;
    const target = this.expr(e.target, scope);
    const place = target.place;
    if (!place) throw this.error('syntax', line, `you can only assign to a variable, not to \`${this.text(e.target)}\``);
    const snap = this.snapshot(scope);
    const code = this.text(e);
    const label = this.text(e.target);
    if (target.ty === 'obj') {
      if (e.op !== '=') throw this.error('type', line, `${e.op} can't be used on a ${objTypeText(target.vt as ObjT)}`);
      const t = target.vt as ObjT;
      const value = t.k === 'iter' || t.k === 'cmp' ? this.expr(e.value, scope).ev : this.valueAs(e.value, t as StlType, scope, line);
      return {
        ty: 'obj',
        vt: t,
        ev: (env) => {
          const v = value(env);
          const old = place.get(env);
          if (old !== v) STL.release(old);
          place.set(env, t.k === 'iter' ? { ...(v as IterV) } : v);
          if (RT.trace) this.record(line, code, snap, env, { kind: 'assign', name: label, old: '…', value: objText(v, t) });
          return v;
        },
        pure: false,
        node: e,
      };
    }
    const type = this.num(target);
    const value = this.expr(e.value, scope);
    const vt = this.num(value);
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
      const backC = converter(ty, type, line);
      compute = (old, env) => backC(f(lc(old), rc(ve(env))));
    }
    const compound = e.op !== '=';
    return {
      ty: type,
      ev: (env) => {
        const old = compound || RT.trace ? place.get(env) : undefined;
        const next = compute(old, env);
        place.set(env, next);
        if (RT.trace) this.record(line, code, snap, env, { kind: 'assign', name: label, old: old === undefined ? '—' : formatValue(old, type), value: formatValue(next, type) });
        return next;
      },
      pure: false,
      node: e,
    };
  }

  /** `freq[x]++`, `it->second--`, `++it` */
  private incdecPlace(e: Expr & { kind: 'incdec' }, scope: Scope): CExpr {
    const line = e.line;
    const target = this.expr(e.target, scope);
    const place = target.place;
    if (!place) throw this.error('syntax', line, `${e.op} needs a variable`);
    const snap = this.snapshot(scope);
    const code = this.text(e);
    const label = this.text(e.target);
    const prefix = e.prefix;
    if (target.ty === 'obj') {
      const t = target.vt as ObjT;
      if (t.k !== 'iter') throw this.error('type', line, `${e.op} can't be used on a ${objTypeText(t)}`);
      const delta = e.op === '++' ? 1 : -1;
      return {
        ty: 'obj',
        vt: t,
        ev: (env) => {
          const it = place.get(env) as IterV;
          const old = { ...it };
          const next = it.c.t === 'vec' ? { ...it, i: it.i + delta } : STL.iterAt(it.c, STL.iterIndex(it) + delta);
          place.set(env, next);
          return prefix ? next : old;
        },
        pure: false,
        node: e,
        temp: true,
      };
    }
    const type = this.num(target);
    if (type === 'bool') throw this.error('type', line, `${e.op} can't be used on a bool`);
    const one = converter('int', type, line)(1);
    const f = this.arith(e.op === '++' ? '+' : '-', type, line);
    return {
      ty: type,
      ev: (env) => {
        const old = place.get(env);
        const next = f(old, one);
        place.set(env, next);
        if (RT.trace) this.record(line, code, snap, env, { kind: 'assign', name: label, old: formatValue(old, type), value: formatValue(next, type) });
        return prefix ? next : old;
      },
      pure: false,
      node: e,
    };
  }

  /** v.push_back(x), m.find(k), s.insert(x), v.erase(v.begin()), … */
  private method(e: Expr & { kind: 'method' }, scope: Scope): CExpr {
    const line = e.line;
    if (e.arrow) throw unsupported(`\`->${e.name}()\` (use (*it).${e.name}() or the container directly)`, line);
    const obj = this.expr(e.obj, scope);
    const t = this.objType(obj, `a container, so .${e.name}() can't be used on it`);
    const objEv = obj.ev;
    const name = this.text(e.obj);
    const code = this.text(e);
    const argc = (n: number | number[]) => {
      const ok = Array.isArray(n) ? n.includes(e.args.length) : e.args.length === n;
      if (!ok) throw this.error('type', line, `\`.${e.name}()\` needs ${Array.isArray(n) ? n.join(' or ') : n} value${n === 1 ? '' : 's'} but got ${e.args.length}`);
    };
    const event = this.opEvent(line, code, scope, name);
    const intR = (ev: (env: Env) => number): CExpr => ({ ty: 'int', ev, pure: false, node: e });
    const boolR = (ev: (env: Env) => boolean): CExpr => ({ ty: 'bool', ev, pure: false, node: e });
    const voidR = (ev: (env: Env) => void): CExpr => ({ ty: 'void', ev: (env) => (ev(env), undefined), pure: false, node: e });
    const iterR = (ct: StlType, ev: (env: Env) => IterV): CExpr => ({ ty: 'obj', vt: { k: 'iter', of: ct }, ev, pure: false, node: e, temp: true });
    if (t.k === 'vector') {
      const vec = (env: Env) => objEv(env) as VecV;
      const iterArg = (k: number) => {
        const c = this.expr(e.args[k] as Expr, scope);
        const it = this.objType(c, 'an iterator');
        if (it.k !== 'iter') throw this.error('type', line, `\`${this.text(c.node)}\` is not an iterator: use ${name}.begin() + i`);
        const ev = c.ev;
        return (env: Env, v: VecV) => {
          const x = ev(env) as IterV;
          if (x.c !== v) throw new PlaygroundError('runtime', at(line, null, `\`${this.text(c.node)}\` is an iterator of another container, not of ${name}`), line);
          if (x.i < 0 || x.i > v.data.length) throw new PlaygroundError('runtime', at(line, null, `\`${this.text(c.node)}\` is outside ${name} (it has ${v.data.length} elements)`), line);
          return x.i;
        };
      };
      switch (e.name) {
        case 'size':
          argc(0);
          return { ty: 'int', ev: (env) => vec(env).data.length, pure: obj.pure, node: e };
        case 'empty':
          argc(0);
          return { ty: 'bool', ev: (env) => vec(env).data.length === 0, pure: obj.pure, node: e };
        case 'push_back':
        case 'emplace_back': {
          argc(1);
          const value = this.valueAs(e.args[0] as Expr, t.of, scope, line);
          return voidR((env) => {
            const c = vec(env);
            const v = value(env);
            c.data.push(v);
            let grew: { from: number; to: number } | null = null;
            if (c.data.length > c.cap) {
              // past the capacity: new memory twice as big, every element copied there (amortised O(1))
              grew = { from: c.cap, to: Math.max(1, c.cap * 2) };
              c.cap = grew.to;
            }
            STL.grow(c, 1);
            RT.libWork++;
            if (RT.trace) event(env, { op: 'push', index: c.data.length - 1, grew });
          });
        }
        case 'pop_back':
          argc(0);
          return voidR((env) => {
            const c = vec(env);
            if (c.data.length === 0) throw new PlaygroundError('runtime', at(line, null, `\`${code}\` on an empty vector: there is nothing to remove`), line);
            STL.release(c.data.pop());
            STL.grow(c, -1);
            RT.libWork++;
            if (RT.trace) event(env, { op: 'pop' });
          });
        case 'back':
        case 'front': {
          argc(0);
          const last = e.name === 'back';
          const at0 = (env: Env): [VecV, number] => {
            const c = vec(env);
            if (c.data.length === 0) throw new PlaygroundError('runtime', at(line, null, `\`${code}\` on an empty vector: there is no element`), line);
            return [c, last ? c.data.length - 1 : 0];
          };
          const place: Place = {
            get: (env) => {
              const [c, i] = at0(env);
              return c.data[i];
            },
            set: (env, v) => {
              const [c, i] = at0(env);
              c.data[i] = v;
            },
          };
          return this.typed(t.of, place.get, e, place);
        }
        case 'at':
          argc(1);
          return this.containerIndex({ ...e, kind: 'index', array: e.obj, index: e.args[0] as Expr }, scope);
        case 'clear':
          argc(0);
          return voidR((env) => {
            const c = vec(env);
            RT.libWork += c.data.length;
            for (const x of c.data) STL.release(x);
            STL.grow(c, -c.data.length);
            c.data = [];
          });
        case 'resize':
        case 'assign': {
          argc(e.name === 'resize' ? [1, 2] : 2);
          const n = this.expr(e.args[0] as Expr, scope);
          if (n.ty === 'obj') throw unsupported(`\`.assign(first, last)\` (build a new vector from the range instead)`, line);
          const nConv = converter(this.num(n), 'int', line);
          const nEv = n.ev;
          const fill = e.args[1] ? this.valueAs(e.args[1], t.of, scope, line) : () => STL.zeroOf(t.of);
          const assign = e.name === 'assign';
          return voidR((env) => {
            const c = vec(env);
            const count = nConv(nEv(env)) as number;
            if (count < 0 || count > MAX_ARRAY_ELEMENTS) throw new PlaygroundError('runtime', at(line, null, `a vector can't have ${withCommas(count)} elements here`), line);
            const x = fill(env);
            const old = c.data.length;
            if (assign) {
              for (const y of c.data) STL.release(y);
              c.data = Array.from({ length: count }, (_, k) => (k === 0 ? x : STL.copy(x)));
              RT.libWork += count;
            } else {
              if (count < old) for (const y of c.data.splice(count)) STL.release(y);
              for (let k = old; k < count; k++) c.data.push(k === old ? x : STL.copy(x));
              RT.libWork += Math.abs(count - old);
            }
            c.cap = Math.max(c.cap, count);
            STL.grow(c, c.data.length - old);
          });
        }
        case 'insert':
        case 'emplace': {
          argc(2);
          const pos = iterArg(0);
          const value = this.valueAs(e.args[1] as Expr, t.of, scope, line);
          return iterR(t, (env) => {
            const c = vec(env);
            const i = pos(env, c);
            const v = value(env);
            // every element from pos on moves one place right: O(elements after pos)
            const shifted = c.data.length - i;
            c.data.splice(i, 0, v);
            if (c.data.length > c.cap) c.cap = Math.max(1, c.cap * 2);
            STL.grow(c, 1);
            RT.libWork += 1 + shifted;
            if (RT.trace) event(env, { op: 'insert', index: i, shifted });
            return { t: 'it', c, i, key: undefined };
          });
        }
        case 'erase': {
          argc([1, 2]);
          const from = iterArg(0);
          const to = e.args[1] ? iterArg(1) : null;
          return iterR(t, (env) => {
            const c = vec(env);
            const i = from(env, c);
            const j = to ? to(env, c) : i + 1;
            if (i >= c.data.length && !to) throw new PlaygroundError('runtime', at(line, null, `\`${code}\`: the position is end(), so there is no element to erase`), line);
            // every element after the erased ones moves left: O(elements after pos)
            const shifted = c.data.length - j;
            for (const x of c.data.splice(i, j - i)) STL.release(x);
            STL.grow(c, -(j - i));
            RT.libWork += 1 + shifted;
            if (RT.trace) event(env, { op: 'erase', index: i, shifted });
            return { t: 'it', c, i, key: undefined };
          });
        }
        case 'begin':
        case 'end': {
          argc(0);
          const end = e.name === 'end';
          return { ...iterR(t, (env) => {
            const c = vec(env);
            return { t: 'it', c, i: end ? c.data.length : 0, key: undefined };
          }), pure: obj.pure };
        }
        case 'rbegin':
        case 'rend':
          throw unsupported('reverse iterators (rbegin / rend): use reverse(v.begin(), v.end()) or a loop from the end', line);
      }
      throw this.error('name', line, `a vector has no .${e.name}() in the playground (supported: size, empty, push_back, pop_back, back, front, at, clear, resize, assign, insert, erase, begin, end)`);
    }
    if (t.k === 'map' || t.k === 'umap' || t.k === 'set' || t.k === 'uset') {
      const isMap = t.k === 'map' || t.k === 'umap';
      const hash = t.k === 'umap' || t.k === 'uset';
      const keyT = t.key;
      const cont = (env: Env) => objEv(env) as MapV | SetV;
      const keyOf = (k: number) => this.valueAs(e.args[k] as Expr, keyT, scope, line);
      const show = (k: unknown) => STL.valueText(k, keyT);
      const opDetail = (c: MapV | SetV, k: unknown, found: boolean | null, action: 'find' | 'insert' | 'erase' | 'update'): ContainerOp =>
        hash ? { op: 'hash', key: show(k), bucket: bucketOf(STL.norm(k), bucketCount(c.m.size)), found, action } : { op: 'tree', key: show(k), found, action };
      switch (e.name) {
        case 'size':
          argc(0);
          return { ty: 'int', ev: (env) => cont(env).m.size, pure: obj.pure, node: e };
        case 'empty':
          argc(0);
          return { ty: 'bool', ev: (env) => cont(env).m.size === 0, pure: obj.pure, node: e };
        case 'clear':
          argc(0);
          return voidR((env) => {
            const c = cont(env);
            RT.libWork += c.m.size;
            if (c.t === 'map') for (const x of c.m.values()) STL.release(x.b);
            STL.grow(c, -c.m.size);
            c.m.clear();
            c.sorted = null;
          });
        case 'find':
        case 'count':
        case 'contains': {
          argc(1);
          const key = keyOf(0);
          const find = e.name === 'find';
          const ev = (env: Env) => {
            const c = cont(env);
            const k = key(env);
            const nk = STL.norm(k);
            RT.libWork += opCost(c);
            const found = c.m.has(nk);
            if (RT.trace) event(env, opDetail(c, k, found, 'find'));
            return { c, nk, found };
          };
          if (find) return iterR(t, (env) => {
            const r = ev(env);
            return { t: 'it', c: r.c, i: 0, key: r.found ? r.nk : STL.END };
          });
          return e.name === 'count' ? intR((env) => (ev(env).found ? 1 : 0)) : boolR((env) => ev(env).found);
        }
        case 'insert':
        case 'emplace': {
          if (isMap) {
            argc(e.name === 'emplace' ? 2 : 1);
            const pairT: StlType = { k: 'pair', a: keyT, b: (t as StlType & { k: 'map' | 'umap' }).val };
            const pair = e.name === 'emplace' ? this.listValue({ ...e, kind: 'list', items: e.args }, pairT, scope, line) : this.valueAs(e.args[0] as Expr, pairT, scope, line);
            return voidR((env) => {
              const c = cont(env) as MapV;
              const p = pair(env) as PairV;
              RT.libWork += opCost(c);
              const had = c.m.has(STL.norm(p.a));
              if (!had) mapEntry(c, p.a, () => p.b);
              if (RT.trace) event(env, opDetail(c, p.a, had, 'insert'));
            });
          }
          argc(1);
          const key = keyOf(0);
          return voidR((env) => {
            const c = cont(env) as SetV;
            const k = key(env);
            RT.libWork += opCost(c);
            const had = c.m.has(STL.norm(k));
            if (!had) setInsert(c, k);
            if (RT.trace) event(env, opDetail(c, k, had, 'insert'));
          });
        }
        case 'erase': {
          argc(1);
          const a = this.expr(e.args[0] as Expr, scope);
          const byIter = a.ty === 'obj' && a.vt?.k === 'iter';
          const key = byIter ? null : keyOf(0);
          const aEv = a.ev;
          return intR((env) => {
            const c = cont(env);
            let nk: unknown;
            let k: unknown;
            if (byIter) {
              const it = aEv(env) as IterV;
              if (it.key === STL.END) throw new PlaygroundError('runtime', at(line, null, `\`${code}\`: the iterator is end(), so there is nothing to erase`), line);
              nk = it.key;
              k = c.t === 'map' ? c.m.get(nk)?.a : c.m.get(nk);
            } else {
              k = (key as (env: Env) => unknown)(env);
              nk = STL.norm(k);
            }
            RT.libWork += opCost(c);
            const had = c.m.has(nk);
            if (had) {
              if (c.t === 'map') STL.release(c.m.get(nk)?.b);
              c.m.delete(nk);
              c.sorted = null;
              STL.grow(c, -1);
            }
            if (RT.trace) event(env, opDetail(c, k, had, 'erase'));
            return had ? 1 : 0;
          });
        }
        case 'at': {
          if (!isMap) break;
          argc(1);
          const key = keyOf(0);
          const entry = (env: Env): PairV => {
            const c = cont(env) as MapV;
            const k = key(env);
            RT.libWork += opCost(c);
            const p = c.m.get(STL.norm(k));
            if (!p) throw new PlaygroundError('runtime', at(line, null, `\`${code}\`: the key ${show(k)} is not in ${name} (.at() doesn't add it; [ ] would)`), line);
            return p;
          };
          const place: Place = { get: (env) => entry(env).b, set: (env, v) => (entry(env).b = v) };
          return this.typed((t as StlType & { k: 'map' | 'umap' }).val, place.get, e, place);
        }
        case 'begin':
        case 'end': {
          argc(0);
          const end = e.name === 'end';
          return { ...iterR(t, (env) => (end ? { t: 'it', c: cont(env), i: 0, key: STL.END } : STL.iterAt(cont(env), 0))), pure: obj.pure };
        }
        case 'lower_bound':
        case 'upper_bound': {
          if (hash) throw this.error('name', line, `an ${t.k === 'umap' ? 'unordered_map' : 'unordered_set'} is not sorted, so it has no .${e.name}() (use a map / set)`);
          argc(1);
          const key = keyOf(0);
          const upper = e.name === 'upper_bound';
          return iterR(t, (env) => {
            const c = cont(env);
            const k = key(env);
            RT.libWork += opCost(c);
            const keys = c.t === 'map' ? STL.ordered(c).map((x) => x.a) : STL.ordered(c);
            let lo = 0;
            let hi = keys.length;
            while (lo < hi) {
              const mid = (lo + hi) >> 1;
              const cmp = STL.compare(keys[mid], k);
              if (cmp < 0 || (upper && cmp === 0)) lo = mid + 1;
              else hi = mid;
            }
            return STL.iterAt(c, lo);
          });
        }
      }
      throw this.error('name', line, `${isMap ? 'a map' : 'a set'} has no .${e.name}() in the playground (supported: size, empty, insert, find, count, erase, ${isMap ? 'at, ' : ''}begin, end${hash ? '' : ', lower_bound, upper_bound'}, clear)`);
    }
    throw this.error('type', line, `\`${name}\` is a ${objTypeText(t)}: it has no .${e.name}()`);
  }

  /** A position for the algorithm functions: an iterator, or a C array name / `arr + n` (a pointer). */
  private iterArg(e: Expr, scope: Scope): { ev: (env: Env) => IterV; elem: ValType; of: StlType } {
    const line = e.line;
    const arrayBase = (x: Expr) => (x.kind === 'var' ? scope.lookup(x.name) : undefined);
    const av = arrayBase(e);
    if (av && av.dims === 1) {
      const read = this.reader(av);
      return { ev: (env) => ({ t: 'it', c: arrayVec(read(env) as ArrayValue), i: 0, key: undefined }), elem: av.type, of: { k: 'vector', of: av.type } };
    }
    if (e.kind === 'binary' && (e.op === '+' || e.op === '-')) {
      const bv = arrayBase(e.left);
      if (bv && bv.dims === 1) {
        const read = this.reader(bv);
        const n = this.expr(e.right, scope);
        const conv = converter(this.num(n), 'int', line);
        const nEv = n.ev;
        const sign = e.op === '+' ? 1 : -1;
        return { ev: (env) => ({ t: 'it', c: arrayVec(read(env) as ArrayValue), i: sign * (conv(nEv(env)) as number), key: undefined }), elem: bv.type, of: { k: 'vector', of: bv.type } };
      }
    }
    const c = this.expr(e, scope);
    const t = this.objType(c, 'an iterator (like v.begin())');
    if (t.k !== 'iter') throw this.error('type', line, `\`${this.text(e)}\` is not a position: use ${this.text(e)}.begin() and ${this.text(e)}.end()`);
    const elem = STL.elementType(t.of) as ValType;
    return { ev: c.ev as (env: Env) => IterV, elem, of: t.of };
  }

  /** The elements between two positions (first, last) of the same container. */
  private rangeArgs(a: Expr, b: Expr, scope: Scope, line: number): (env: Env) => { data: unknown[]; from: number; to: number; c: Container } {
    const first = this.iterArg(a, scope);
    const last = this.iterArg(b, scope);
    const fa = first.ev;
    const la = last.ev;
    return (env) => {
      const x = fa(env);
      const y = la(env);
      if (x.c !== y.c) throw new PlaygroundError('runtime', at(line, null, `\`${this.text(a)}\` and \`${this.text(b)}\` must be positions in the same container`), line);
      if (x.c.t === 'vec') {
        if (x.i < 0 || y.i > x.c.data.length || x.i > y.i) throw new PlaygroundError('runtime', at(line, null, `the range \`${this.text(a)}\` … \`${this.text(b)}\` is outside the container (it has ${x.c.data.length} elements)`), line);
        return { data: x.c.data, from: x.i, to: y.i, c: x.c };
      }
      const values = STL.rangeValues(x, y);
      return { data: values, from: 0, to: values.length, c: x.c };
    };
  }

  /** sort, reverse, swap, min_element, max_element, accumulate, count, find, binary_search, lower_bound, upper_bound, unique, make_pair */
  private library(e: Expr & { kind: 'call' }, scope: Scope): CExpr {
    const line = e.line;
    const name = e.name;
    const args = e.args;
    const argc = (n: number | number[]) => {
      const ok = Array.isArray(n) ? n.includes(args.length) : args.length === n;
      if (!ok) throw this.error('type', line, `\`${name}\` needs ${Array.isArray(n) ? n.join(' or ') : n} values but got ${args.length}`);
    };
    const iterOut = (of: StlType, ev: (env: Env) => IterV): CExpr => ({ ty: 'obj', vt: { k: 'iter', of }, ev, pure: false, node: e, temp: true });
    switch (name) {
      case 'make_pair': {
        argc(2);
        const a = this.expr(args[0] as Expr, scope);
        const b = this.expr(args[1] as Expr, scope);
        const ta: ValType = a.ty === 'obj' ? (a.vt as StlType) : this.num(a);
        const tb: ValType = b.ty === 'obj' ? (b.vt as StlType) : this.num(b);
        const t: StlType = { k: 'pair', a: ta, b: tb };
        const va = this.valueAs(args[0] as Expr, ta, scope, line);
        const vb = this.valueAs(args[1] as Expr, tb, scope, line);
        return { ty: 'obj', vt: t, ev: (env) => ({ t: 'pair', a: va(env), b: vb(env) }) satisfies PairV, pure: false, node: e, temp: true };
      }
      case 'swap': {
        argc(2);
        const a = this.expr(args[0] as Expr, scope);
        const b = this.expr(args[1] as Expr, scope);
        const pa = a.place ?? (a.node.kind === 'index' ? this.arrayPlace(a.node, scope) : null);
        const pb = b.place ?? (b.node.kind === 'index' ? this.arrayPlace(b.node, scope) : null);
        if (!pa || !pb) throw this.error('type', line, 'swap needs two variables or elements');
        if (a.ty !== b.ty) throw this.error('type', line, `swap needs two values of the same type (\`${this.text(args[0] as Expr)}\` and \`${this.text(args[1] as Expr)}\` differ)`);
        const snap = this.snapshot(scope);
        const code = this.text(e);
        return {
          ty: 'void',
          ev: (env) => {
            const x = pa.get(env);
            const y = pb.get(env);
            pa.set(env, y);
            pb.set(env, x);
            RT.libWork++;
            if (RT.trace) this.record(line, code, snap, env, { kind: 'assign', name: `${this.text(args[0] as Expr)} ↔ ${this.text(args[1] as Expr)}`, old: a.ty === 'obj' ? '…' : formatValue(x, a.ty as RuntimeType), value: a.ty === 'obj' ? '…' : formatValue(y, a.ty as RuntimeType) });
          },
          pure: false,
          node: e,
        };
      }
    }
    argc(name === 'sort' ? [2, 3] : name === 'accumulate' || name === 'count' || name === 'find' || name === 'binary_search' || name === 'lower_bound' || name === 'upper_bound' ? 3 : 2);
    const first = this.iterArg(args[0] as Expr, scope);
    const range = this.rangeArgs(args[0] as Expr, args[1] as Expr, scope, line);
    const elem = first.elem;
    const of = first.of;
    const snap = this.snapshot(scope);
    const code = this.text(e);
    const label = this.text(args[0] as Expr).replace(/\.begin\(\)$/, '');
    const sortedCheck = (r: { data: unknown[]; from: number; to: number }) => {
      for (let k = r.from + 1; k < r.to; k++) {
        if (STL.compare(r.data[k - 1], r.data[k]) > 0) {
          warn(at(line, null, `\`${name}\` needs a sorted range, but ${label} is not sorted here: the answer can be wrong. Sort it first.`));
          return;
        }
      }
    };
    switch (name) {
      case 'sort': {
        const cmpArg = args[2] ? this.expr(args[2], scope) : null;
        if (cmpArg && (cmpArg.ty !== 'obj' || cmpArg.vt?.k !== 'cmp')) throw this.error('type', line, `the third value of sort must be a comparator, like greater<int>() or a lambda`);
        const cmpEv = cmpArg?.ev;
        return {
          ty: 'void',
          ev: (env) => {
            const r = range(env);
            const part = r.data.slice(r.from, r.to);
            const less = cmpEv ? (cmpEv(env) as (a: unknown, b: unknown) => boolean) : null;
            // sort's own recursion stack: about log₂ N frames while it runs (its O(log N) extra space)
            const stack = part.length > 1 ? 16 * Math.ceil(Math.log2(part.length)) : 0;
            RT.mem += stack;
            if (RT.mem > RT.peakMem) RT.peakMem = RT.mem;
            part.sort(less ? (x, y) => (less(x, y) ? -1 : less(y, x) ? 1 : 0) : STL.compare);
            RT.mem -= stack;
            for (let k = 0; k < part.length; k++) r.data[r.from + k] = part[k];
            // the cost model: N log₂ N comparisons
            RT.libWork += nLogN(part.length);
            if (RT.trace) this.record(line, code, snap, env, { kind: 'container', name: label, op: 'sort', detail: { op: 'other' } });
          },
          pure: false,
          node: e,
        };
      }
      case 'reverse':
        return {
          ty: 'void',
          ev: (env) => {
            const r = range(env);
            const part = r.data.slice(r.from, r.to).reverse();
            for (let k = 0; k < part.length; k++) r.data[r.from + k] = part[k];
            RT.libWork += part.length;
            if (RT.trace) this.record(line, code, snap, env, { kind: 'container', name: label, op: 'reverse', detail: { op: 'other' } });
          },
          pure: false,
          node: e,
        };
      case 'min_element':
      case 'max_element': {
        const max = name === 'max_element';
        const fa = first.ev;
        return iterOut(of, (env) => {
          const r = range(env);
          const base = fa(env);
          let best = r.from;
          for (let k = r.from + 1; k < r.to; k++) {
            const c = STL.compare(r.data[k], r.data[best]);
            if (max ? c > 0 : c < 0) best = k;
          }
          RT.libWork += r.to - r.from;
          return r.c.t === 'vec' ? { ...base, i: best } : STL.iterAt(r.c, best);
        });
      }
      case 'accumulate': {
        const init = this.expr(args[2] as Expr, scope);
        const ty = this.num(init);
        const add = this.arith('+', ty === 'bool' ? 'int' : ty, line);
        const conv = converter(isStl(elem) ? 'int' : (elem as RuntimeType), ty === 'bool' ? 'int' : ty, line);
        const iEv = init.ev;
        if (isStl(elem)) throw this.error('type', line, `accumulate adds numbers, but the elements of ${label} are ${valTypeText(elem)}`);
        return {
          ty: ty === 'bool' ? 'int' : ty,
          ev: (env) => {
            const r = range(env);
            let acc = iEv(env);
            for (let k = r.from; k < r.to; k++) acc = add(acc, conv(r.data[k]));
            RT.libWork += r.to - r.from;
            return acc;
          },
          pure: false,
          node: e,
        };
      }
      case 'count':
      case 'find':
      case 'binary_search':
      case 'lower_bound':
      case 'upper_bound': {
        const value = this.valueAs(args[2] as Expr, elem, scope, line);
        const fa = first.ev;
        if (name === 'count') return { ty: 'int', ev: (env) => {
          const r = range(env);
          const v = value(env);
          let n = 0;
          for (let k = r.from; k < r.to; k++) if (STL.equal(r.data[k], v)) n++;
          RT.libWork += r.to - r.from;
          return n;
        }, pure: false, node: e };
        if (name === 'find') return iterOut(of, (env) => {
          const r = range(env);
          const v = value(env);
          let k = r.from;
          while (k < r.to && !STL.equal(r.data[k], v)) k++;
          RT.libWork += k - r.from + 1;
          return r.c.t === 'vec' ? { ...fa(env), i: k } : STL.iterAt(r.c, k);
        });
        const upper = name === 'upper_bound';
        const search = (env: Env) => {
          const r = range(env);
          sortedCheck(r);
          const v = value(env);
          let lo = r.from;
          let hi = r.to;
          while (lo < hi) {
            const mid = (lo + hi) >> 1;
            const c = STL.compare(r.data[mid], v);
            if (c < 0 || (upper && c === 0)) lo = mid + 1;
            else hi = mid;
          }
          // the cost model: log₂ N steps
          RT.libWork += Math.max(1, Math.ceil(Math.log2(r.to - r.from + 1)));
          return { r, lo, v };
        };
        if (name === 'binary_search') return { ty: 'bool', ev: (env) => {
          const { r, lo, v } = search(env);
          return lo < r.to && STL.equal(r.data[lo], v);
        }, pure: false, node: e };
        return iterOut(of, (env) => {
          const { r, lo } = search(env);
          return r.c.t === 'vec' ? { ...fa(env), i: lo } : STL.iterAt(r.c, lo);
        });
      }
      case 'unique': {
        const fa = first.ev;
        return iterOut(of, (env) => {
          const r = range(env);
          let w = r.from;
          for (let k = r.from; k < r.to; k++) if (k === r.from || !STL.equal(r.data[k], r.data[w - 1])) r.data[w++] = r.data[k];
          RT.libWork += r.to - r.from;
          return { ...fa(env), i: w };
        });
      }
    }
    throw this.error('name', line, `the function \`${name}\` is not supported in the playground yet`);
  }

  /** A C array cell as a place (for swap(a[i], a[j])). */
  private arrayPlace(node: Expr & { kind: 'index' }, scope: Scope): Place {
    const acc = this.access(node, scope);
    return {
      get: (env) => {
        const arr = acc.array(env);
        return arr.data[acc.locate(env, arr)];
      },
      set: (env, v) => {
        const arr = acc.array(env);
        arr.data[acc.locate(env, arr)] = v;
      },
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
      if (p.stl) return this.objParam(a, p, decl.name, line, scope);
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
    // rule 1: a function is written above the code that calls it (no prototypes in the playground)
    const caller = this.fn;
    if (caller && caller.start !== undefined && decl.start > caller.start && decl.name !== caller.name && !(decl.className && caller.className === decl.className)) {
      const plainName = decl.name.replace(/^\w+::/, '');
      const text = at(line, null, `${plainName} is used before it is defined. Write it above ${caller.name.replace(/^\w+::/, '')} (rule 1).`);
      if (this.program.lang === 'c') this.ruleOneWarnings.push(text);
      else {
        const err = new PlaygroundError('name', text, line);
        err.compiler = `g++ says: '${plainName}' was not declared in this scope`;
        throw err;
      }
    }
    const snap = this.snapshot(scope);
    const name = decl.name;
    const plainCallee = name.replace(/^\w+::/, '');
    const callText = this.text(e).replace(/^\w+\./, '');
    const paramNames = decl.params.map((p) => p.name);
    return {
      ty: decl.returnStl ? 'obj' : decl.returnType === 'void' ? 'void' : decl.returnType,
      ...(decl.returnStl ? { vt: decl.returnStl, temp: true } : {}),
      ev: (env) => {
        // A plain loop (not .map): each nested call should use as little of the JS stack as possible.
        const values: unknown[] = new Array(prepared.length);
        for (let k = 0; k < prepared.length; k++) {
          const p = prepared[k] as (typeof prepared)[number];
          values[k] = p.convert(p.ev(env));
        }
        if (RT.trace) {
          const shown = values.map((v, k) => {
            const pk = prepared[k] as { isArray: boolean; type: RuntimeType; vt?: ObjT };
            if (pk.vt) return objText(v, pk.vt);
            return pk.isArray ? (v as ArrayValue).name : formatValue(v, pk.type);
          });
          this.record(line, `${name}(…)`, snap, env, { kind: 'call', call: `${plainCallee}(${shown.join(', ')})`, fn: plainCallee, copies: paramNames.map((p, k) => ({ param: p, value: shown[k] ?? '' })) });
          RT.callSites.push({ line, text: callText });
          try {
            return invoke(fn, values, line);
          } finally {
            RT.callSites.pop();
          }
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
  // arrays and containers count their elements themselves (when they are made)
  return scope.order.reduce((sum, v) => sum + (v.dims > 0 || v.vt ? 0 : TYPE_BYTES[v.type]), 0);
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

/** At the end of a block, its containers stop using memory (unless one is being returned). */
function releaseContainers(slots: number[], run: (env: Env) => Signal): (env: Env) => Signal {
  return (env) => {
    const sig = run(env);
    for (const slot of slots) {
      const v = env[slot];
      if (v !== undefined && v !== RT.ret) STL.release(v);
      env[slot] = undefined;
    }
    return sig;
  };
}

/** Local names a function returns (`return res;`): in the entry function they are the output. */
function returnedNames(f: FunctionDecl): Set<string> {
  const out = new Set<string>();
  const walk = (s: Stmt): void => {
    switch (s.kind) {
      case 'return':
        if (s.value?.kind === 'var') out.add(s.value.name);
        break;
      case 'block':
        s.body.forEach(walk);
        break;
      case 'if':
        walk(s.then);
        if (s.else) walk(s.else);
        break;
      case 'for':
      case 'while':
      case 'dowhile':
      case 'foreach':
        walk(s.body);
        break;
      default:
        break;
    }
  };
  walk(f.body);
  return out;
}

/** The algorithm / utility functions of v4 (docs/STL_V4.md "algorithm / numeric"). */
const LIBRARY = new Set(['sort', 'reverse', 'swap', 'min_element', 'max_element', 'accumulate', 'count', 'find', 'binary_search', 'lower_bound', 'upper_bound', 'unique', 'make_pair']);

const nLogN = (n: number) => (n < 2 ? n : Math.ceil(n * Math.log2(n)));

/** The cost model of one set / map operation: 1 for a hash table (average), log₂ size for a tree. */
function opCost(c: MapV | SetV): number {
  return c.type.k === 'umap' || c.type.k === 'uset' ? 1 : Math.max(1, Math.ceil(Math.log2(c.m.size + 1)));
}

/** The simplified hash table of the picture: 8 buckets, doubling while there are more keys than buckets. */
export function bucketCount(size: number): number {
  let b = 8;
  while (size > b) b *= 2;
  return b;
}

export function bucketOf(key: unknown, buckets: number): number {
  let h: number;
  if (typeof key === 'number') h = Math.trunc(key);
  else if (typeof key === 'bigint') h = Number(BigInt.asIntN(32, key));
  else {
    h = 0;
    for (const ch of String(key)) h = (Math.imul(h, 31) + ch.charCodeAt(0)) | 0;
  }
  return ((h % buckets) + buckets) % buckets;
}

function setInsert(c: SetV, k: unknown): void {
  const nk = STL.norm(k);
  if (c.m.has(nk)) return;
  c.m.set(nk, k);
  c.sorted = null;
  STL.grow(c, 1);
}

/** The entry for key k (made with `make()` as its value when it is missing). */
function mapEntry(c: MapV, k: unknown, make: () => unknown): PairV {
  const nk = STL.norm(k);
  let p = c.m.get(nk);
  if (!p) {
    p = { t: 'pair', a: k, b: make() };
    c.m.set(nk, p);
    c.sorted = null;
    STL.grow(c, 1);
  }
  return p;
}

function fillFrom(c: Container, values: unknown[]): void {
  if (c.t === 'vec') {
    c.data = values.map((x) => STL.copy(x));
    c.cap = c.data.length;
    STL.grow(c, c.data.length);
  } else if (c.t === 'set') for (const v of values) setInsert(c, v);
  else for (const v of values) {
    const p = v as PairV;
    mapEntry(c, p.a, () => STL.copy(p.b));
  }
}

/** A C array seen through an iterator (sort(a, a + n)): a vector view over the same cells. */
const arrayViews = new WeakMap<ArrayValue, VecV>();
function arrayVec(a: ArrayValue): VecV {
  let v = arrayViews.get(a);
  if (!v) {
    v = { t: 'vec', data: a.data, cap: a.data.length, type: { k: 'vector', of: a.type }, cnt: false, bytes: 0 };
    arrayViews.set(a, v);
  }
  return v;
}

function objTypeText(t: ObjT): string {
  if (t.k === 'iter') return `${valTypeText(t.of)} iterator`;
  if (t.k === 'cmp') return 'comparator';
  return valTypeText(t);
}

function objText(v: unknown, t: ObjT): string {
  if (t.k === 'cmp') return 'comparator';
  if (t.k === 'iter') return STL.valueText(v, t.of);
  return STL.valueText(v, t);
}

/** A container variable for the Variables panel, with what its picture needs. */
function objTraceVar(name: string, v: unknown, t: ObjT): TraceVar {
  if (v === undefined) return { name, value: '—' };
  const value = objText(v, t);
  if (!STL.isObj(v)) return { name, value };
  if (v.t === 'vec' && t.k === 'vector') return { name, value, container: { kind: 'vector', cells: v.data.slice(0, TRACE_CELLS).map((x) => STL.valueText(x, t.of, 4)), size: v.data.length, capacity: v.cap } };
  if (v.t === 'pair' && t.k === 'pair') return { name, value, container: { kind: 'pair', first: STL.valueText(v.a, t.a), second: STL.valueText(v.b, t.b) } };
  if (v.t === 'map' || v.t === 'set') {
    const isSet = v.t === 'set';
    const hash = v.type.k === 'umap' || v.type.k === 'uset';
    const keyT = v.type.key;
    if (hash) {
      const n = bucketCount(v.m.size);
      const buckets: string[][] = Array.from({ length: n }, () => []);
      const entries = v.t === 'map' ? STL.ordered(v).map((e) => ({ k: e.a, text: `${STL.valueText(e.a, keyT)}: ${STL.valueText(e.b, v.type.val, 4)}` })) : STL.ordered(v).map((k) => ({ k, text: STL.valueText(k, keyT) }));
      for (const e of entries.slice(0, 64)) buckets[bucketOf(STL.norm(e.k), n)]?.push(e.text);
      return { name, value, container: { kind: 'hash', set: isSet, buckets: buckets.slice(0, 32), size: v.m.size, bucketCount: n } };
    }
    const keys = v.t === 'map' ? STL.ordered(v).slice(0, TRACE_CELLS).map((e) => STL.valueText(e.a, keyT)) : STL.ordered(v).slice(0, TRACE_CELLS).map((k) => STL.valueText(k, keyT));
    const values = v.t === 'map' ? STL.ordered(v).slice(0, TRACE_CELLS).map((e) => STL.valueText(e.b, v.type.val, 4)) : null;
    return { name, value, container: { kind: 'sorted', set: isSet, keys, values, size: v.m.size } };
  }
  return { name, value };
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

/** The raw values of a snapshot, in the order of its variables. */
function snapValues(snap: (env: Env) => TraceVar[], env: Env): unknown[] {
  const raw = (snap as { raw?: (env: Env) => unknown[] }).raw;
  return raw ? raw(env) : [];
}

/** The scene draws up to SCENE_CELLS cells of a 1D array or vector, then "…" and the last TAIL_CELLS. */
const SCENE_CELLS = 40;
const TAIL_CELLS = 3;

/** Part 30: a vector of numbers as an array's cells (null: not a vector of numbers). */
function vectorCells(value: unknown, t: ObjT): TraceArray | null {
  if (t.k !== 'vector' || isStl(t.of) || !STL.isObj(value) || value.t !== 'vec') return null;
  const text = (x: unknown) => STL.valueText(x, t.of, 4);
  const data = value.data;
  return { dims: [data.length], cells: [data.slice(0, SCENE_CELLS).map(text)], read: [], write: [], pointers: [], ...(data.length > SCENE_CELLS ? { tail: data.slice(-TAIL_CELLS).map(text) } : {}) };
}

function traceArray(a: ArrayValue): TraceArray {
  const cell = (x: unknown) => (x === undefined ? '—' : formatValue(x, a.type));
  if (a.dims.length === 1)
    return { dims: [...a.dims], cells: [a.data.slice(0, SCENE_CELLS).map(cell)], read: [], write: [], pointers: [], ...(a.data.length > SCENE_CELLS ? { tail: a.data.slice(-TAIL_CELLS).map(cell) } : {}) };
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
  // containers passed by value were copies for this call: they end with it (unless returned)
  for (const slot of fn.byValueSlots) if (env[slot] !== RT.ret) STL.release(env[slot]);
  RT.depth--;
  RT.mem -= frame;
  if (sig !== RETURN) {
    if ((fn.decl.returnType !== 'void' || fn.decl.returnStl) && fn.decl.name !== 'main') {
      // only when this path really runs (half(10) is fine, half(7) stops)
      const end = fn.endLine ?? fn.decl.line;
      throw new PlaygroundError('runtime', at(end, null, `${fn.decl.name.replace(/^\w+::/, '')} ended without returning a value. In C/C++ the caller gets a garbage value. Add a return for this case.`), end);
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

/** A container argument from the inputs box: "[2,7,11,15]", "2, 7, 11", "[[1,3],[2,6]]" (LeetCode syntax). */
export function containerArg(raw: ArgInput, t: StlType, name: string): unknown {
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    const text = raw.trim();
    if (text.startsWith('[') || text.startsWith('{')) {
      try {
        parsed = JSON.parse(text.replace(/^\{/, '[').replace(/\}$/, ']'));
      } catch {
        throw new PlaygroundError('type', `${name} must be written like [1,2,3] (or [[1,2],[3,4]]); got "${text}"`, 0);
      }
    } else parsed = text === '' ? [] : text.split(',').map((x) => x.trim());
  }
  const build = (x: unknown, tt: ValType, where: string): unknown => {
    if (!isStl(tt)) {
      if (Array.isArray(x)) throw new PlaygroundError('type', `${where} must be a single value, not a list`, 0);
      return argValue(typeof x === 'number' || typeof x === 'string' || typeof x === 'bigint' || typeof x === 'boolean' ? x : String(x), tt, where);
    }
    if (tt.k === 'class') return STL.make(tt);
    if (!Array.isArray(x)) throw new PlaygroundError('type', `${where} must be a list like [1,2,3]`, 0);
    switch (tt.k) {
      case 'pair': {
        if (x.length !== 2) throw new PlaygroundError('type', `${where} must be a pair like [1,2]`, 0);
        return { t: 'pair', a: build(x[0], tt.a, where), b: build(x[1], tt.b, where) } satisfies PairV;
      }
      case 'vector': {
        if (x.length > MAX_ARRAY_ELEMENTS) throw new PlaygroundError('runtime', `vector too big for the playground (${name})`, 0);
        const c = STL.make(tt) as VecV;
        c.data = x.map((y) => build(y, tt.of, `each value of ${name}`));
        c.cap = c.data.length;
        STL.grow(c, c.data.length);
        return c;
      }
      case 'set':
      case 'uset': {
        const c = STL.make(tt) as SetV;
        for (const y of x) setInsert(c, build(y, tt.key, `each value of ${name}`));
        return c;
      }
      case 'map':
      case 'umap': {
        const c = STL.make(tt) as MapV;
        for (const y of x) {
          const p = build(y, { k: 'pair', a: tt.key, b: tt.val }, `each entry of ${name}`) as PairV;
          mapEntry(c, p.a, () => p.b);
        }
        return c;
      }
    }
  };
  return build(parsed, t, name);
}

/** The default sample for a container parameter. */
export function defaultContainerArg(t: StlType): string {
  if (t.k === 'vector') {
    if (isStl(t.of) && t.of.k === 'vector') return '[[1, 2, 3], [4, 5, 6], [7, 8, 9]]';
    if (isStl(t.of) && t.of.k === 'pair') return '[[1, 3], [8, 10], [2, 6], [15, 18]]';
    return `[${DEFAULT_ARRAY}]`;
  }
  return '[]';
}

// ---------- running ----------

/** Parses (if needed), compiles and runs. Never throws: errors come back in `error`. */
export function run(source: string | Program, options: RunOptions = {}): RunResult {
  RT = {
    out: [], outLen: 0, outputCut: false, warnings: [], warned: new Set(), loopIters: [], loopStarts: [], totalIters: 0, calls: 0, depth: 0,
    maxWork: options.maxWork ?? Infinity, globals: [], ret: undefined, trace: options.trace ? [] : null, traceCut: false, lastCallLine: 0, maxDepth: 0, mem: 0, peakMem: 0, libWork: 0, runawayAt: options.runawayAt ?? RUNAWAY_ITERATIONS, access: [], vecAccess: [], stdin: options.stdin ?? '', inPos: 0, entryName: null, callSites: [],
  };
  STL.memHook.add = (bytes) => {
    RT.mem += bytes;
    if (RT.mem > RT.peakMem) RT.peakMem = RT.mem;
  };
  STL.memHook.counting = true;
  let compiler: Compiler | null = null;
  let entryCall: string | null = null;
  let returnType: TypeName | null = null;
  let returnValue: string | null = null;
  let error: PlaygroundError | null = null;
  try {
    const program = typeof source === 'string' ? parseSource(source, options.lang ?? 'cpp') : source;
    compiler = new Compiler(program);
    const compiled = compiler.compileProgram();
    for (const w of compiler.ruleOneWarnings) warn(w);
    RT.globals = new Array(compiled.globalsCount());
    compiled.top([]);
    const entryName = options.entry !== undefined ? (resolveEntry(program, options.entry) ?? options.entry) : defaultEntry(program);
    if (entryName) {
      const fn = compiler.fns.get(entryName);
      if (!fn) throw new PlaygroundError('name', `There is no function called \`${entryName}\``, 0);
      RT.entryName = entryName;
      // inputs by name; when none of the names match (a LeetCode method calls its array `nums`), by
      // position: lists go to the list parameters in order, single values to the others
      const given0 = options.args ?? {};
      const byPosition = Object.keys(given0).length > 0 && fn.decl.params.every((p) => !(p.name in given0));
      const isList = (v: ArgInput) => Array.isArray(v) || (typeof v === 'string' && /^\s*\[|,/.test(v));
      const lists = Object.values(given0).filter(isList);
      const singles = Object.values(given0).filter((v) => !isList(v));
      const values = fn.decl.params.map((p) => {
        const given = byPosition ? (p.stl || p.dims ? lists.shift() : singles.shift()) : options.args?.[p.name];
        if (p.stl) {
          // the input container (not auxiliary); a by-value parameter then gets its own copy (O(size))
          STL.memHook.counting = false;
          const input = containerArg(given ?? defaultContainerArg(p.stl), p.stl, p.name);
          STL.memHook.counting = true;
          if (p.ref || p.stl.k === 'class') return input;
          RT.libWork += STL.sizeOf(input);
          return STL.copy(input);
        }
        if (p.dims) return arrayArg(given ?? DEFAULT_ARRAY, p, literalSize(p.dims[1]));
        if (Array.isArray(given)) throw new PlaygroundError('type', `${p.name} is a single value, not a list`, 0);
        return argValue((given as number | string | bigint | boolean | undefined) ?? defaultArg(p.name), p.type, p.name);
      });
      entryCall = `${fn.decl.name.replace(/^\w+::/, '')}(${values.map((v, k) => {
        const p = fn.decl.params[k] as Param;
        if (p.stl) return STL.leetcodeText(v, p.stl);
        return p.dims ? arrayText(v as ArrayValue) : formatValue(v, p.type as RuntimeType);
      }).join(', ')})`;
      returnType = fn.decl.returnType;
      const r = invoke(fn, values, fn.decl.line, true);
      if (fn.decl.returnStl && r !== undefined) returnValue = STL.leetcodeText(r, fn.decl.returnStl);
      else if (fn.decl.returnType !== 'void' && r !== undefined) returnValue = showResult(r, fn.decl.returnType as RuntimeType);
    }
  } catch (e) {
    if (e instanceof PlaygroundError) error = e;
    else if (e instanceof RangeError) {
      // The browser's own stack ran out before our 2,000-call limit: say how deep it really got.
      const depth = RT.maxDepth.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      error = new PlaygroundError('recursion', `Stopped: more than ${depth} nested calls (Line ${RT.lastCallLine}). Is the base case missing?`, RT.lastCallLine);
    } else throw e;
  }
  const loops: LoopStat[] = (compiler?.loops ?? []).map(({ id, ...l }) => ({ ...l, runs: [...l.runs], total: RT.loopIters[id] ?? 0, starts: RT.loopStarts[id] ?? 0 }));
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
