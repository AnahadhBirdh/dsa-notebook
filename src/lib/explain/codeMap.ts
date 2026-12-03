// "Explain my code", part 1: the code map (docs/EXPLAIN_MY_CODE.md "Code map"). From the syntax
// tree: the parts of the function (setup, loops with their nesting, ifs, return / print, recursive
// calls), each with its line range and a plain-words description. The top-level parts are also the
// animation's chapters.

import type { Expr, FunctionDecl, Program, Stmt } from '../../playground/ast';
import { endLine, expressionsIn, isLoop, loopShape, selfCalls, textOf, type LoopShape, type LoopStmt } from './astTools';

export type PartKind = 'setup' | 'loop' | 'if' | 'return' | 'print' | 'recursive-call' | 'statement';

export interface CodePart {
  id: string;
  kind: PartKind;
  from: number;
  to: number;
  /** Chapter name ("Setup", "Loop on i", "Return"). */
  title: string;
  /** "Line 2: creates `c = 0`" */
  text: string;
  /** Parts inside it (a nested loop inside its loop, an if inside a loop…). */
  children: CodePart[];
  /** A loop's variable. */
  loopVar?: string | null;
  /** The function it belongs to. */
  fn?: string;
}

export interface CodeMap {
  fn: string;
  /** "countFactors(int N)" */
  signature: string;
  returnType: string;
  recursive: boolean;
  parts: CodePart[];
  /** Loops in the function (all levels) and whether one is inside another. */
  loopCount: number;
  nested: boolean;
  /** The first `if` condition (for the summary). */
  firstCheck: string | null;
  /** What it returns (`c`), or null. */
  returns: string | null;
  prints: boolean;
}

export const linesText = (from: number, to: number) => (from === to ? `Line ${from}` : `Lines ${from}-${to}`);

const code = (s: string) => `\`${s.replace(/\s+/g, ' ').trim()}\``;

function amountText(program: Program, amount: Expr | null): string {
  return amount ? textOf(program, amount) : '1';
}

/** "+1 each round", "×2 each round", "÷2 each round". */
export function updateText(program: Program, shape: LoopShape): string | null {
  const u = shape.update;
  if (!u) return null;
  const a = amountText(program, u.amount);
  switch (u.kind) {
    case 'add':
      return `+${a} each round`;
    case 'sub':
      return `−${a} each round`;
    case 'mul':
      return `×${a} each round`;
    case 'div':
      return `÷${a} each round`;
    default:
      return `${code(textOf(program, u.expr))} each round`;
  }
}

function loopText(program: Program, s: LoopStmt, before: readonly Stmt[]): { text: string; variable: string | null } {
  const shape = loopShape(s, before);
  const range = linesText(s.line, endLine(program, s));
  const cond = s.kind === 'for' ? s.cond : s.cond;
  const pieces: string[] = [];
  if (s.kind === 'for' && shape.variable && shape.start) pieces.push(`${code(shape.variable)} from ${textOf(program, shape.start)}`);
  if (cond) pieces.push(`while ${code(textOf(program, cond))}`);
  const update = updateText(program, shape);
  if (update) pieces.push(s.kind === 'for' || !shape.variable ? update : `${code(shape.variable)} ${update}`);
  const kind = s.kind === 'dowhile' ? 'do-while loop' : 'loop';
  return { text: `${range}: ${kind}${pieces.length ? `, ${pieces.join(', ')}` : ''}`, variable: shape.variable };
}

/** `cout << a << b` (the leftmost operand of a chain of <<). */
function coutChain(e: Expr): Expr[] | null {
  if (e.kind === 'binary' && e.op === '<<') {
    if (e.left.kind === 'var' && e.left.name === 'cout') return [e.right];
    const left = coutChain(e.left);
    return left ? [...left, e.right] : null;
  }
  return null;
}

const isPrint = (s: Stmt): boolean => s.kind === 'expr' && ((s.expr.kind === 'call' && (s.expr.name === 'print' || s.expr.name === 'printf')) || coutChain(s.expr) !== null);

function selfCallsIn(fn: FunctionDecl, s: Stmt): (Expr & { kind: 'call' })[] {
  return expressionsIn(s).filter((e): e is Expr & { kind: 'call' } => e.kind === 'call' && e.name === fn.name);
}

function setupText(program: Program, s: Stmt): string {
  if (s.kind === 'decl') {
    return `creates ${s.decls
      .map((d) => {
        if (d.dims) return `array ${code(`${d.name}${d.dims.map((x) => `[${x ? textOf(program, x) : ''}]`).join('')}`)}`;
        return d.init ? code(`${d.name} = ${textOf(program, d.init)}`) : code(d.name);
      })
      .join(', ')}`;
  }
  if (s.kind === 'expr' && s.expr.kind === 'assign') return `sets ${code(textOf(program, s.expr))}`;
  return `runs ${code(textOf(program, s).replace(/;$/, ''))}`;
}

/** Parts inside a loop or an if: nested loops, ifs, returns, prints, recursive calls. */
function innerParts(program: Program, fn: FunctionDecl, body: Stmt, prefix: string): CodePart[] {
  const stmts = body.kind === 'block' ? body.body : [body];
  const out: CodePart[] = [];
  stmts.forEach((s, k) => {
    const id = `${prefix}.${out.length + 1}`;
    if (isLoop(s)) {
      const { text, variable } = loopText(program, s, stmts.slice(0, k));
      out.push({ id, kind: 'loop', from: s.line, to: endLine(program, s), title: `Loop on ${variable ?? '…'}`, text, loopVar: variable, children: innerParts(program, fn, s.body, id) });
    } else if (s.kind === 'if') {
      out.push(ifPart(program, fn, s, id));
    } else if (s.kind === 'block') {
      out.push(...innerParts(program, fn, s, prefix));
    } else if (s.kind === 'return') {
      out.push(returnPart(program, fn, s, id));
    } else if (isPrint(s)) {
      out.push({ id, kind: 'print', from: s.line, to: s.line, title: 'Print', text: `Line ${s.line}: prints ${code(printArgs(program, s))}`, children: [] });
    } else if (selfCallsIn(fn, s).length) {
      out.push(...recursiveParts(program, fn, s, id));
    }
  });
  return out;
}

function printArgs(program: Program, s: Stmt): string {
  if (s.kind !== 'expr') return textOf(program, s);
  const chain = coutChain(s.expr);
  if (chain) return chain.filter((x) => !(x.kind === 'var' && x.name === 'endl')).map((a) => textOf(program, a)).join(', ');
  return s.expr.kind === 'call' ? s.expr.args.map((a) => textOf(program, a)).join(', ') : textOf(program, s);
}

function recursiveParts(program: Program, fn: FunctionDecl, s: Stmt, id: string): CodePart[] {
  return selfCallsIn(fn, s).map((c, k) => ({
    id: `${id}.c${k + 1}`,
    kind: 'recursive-call' as const,
    from: c.line,
    to: c.line,
    title: 'Calls itself',
    text: `Line ${c.line}: calls itself with ${code(c.args.map((a) => textOf(program, a)).join(', '))}`,
    children: [],
  }));
}

function returnPart(program: Program, fn: FunctionDecl, s: Stmt & { kind: 'return' }, id: string): CodePart {
  const value = s.value ? textOf(program, s.value) : null;
  return {
    id,
    kind: 'return',
    from: s.line,
    to: s.line,
    title: 'Return',
    text: value ? `Line ${s.line}: returns ${code(value)}` : `Line ${s.line}: returns (ends the function)`,
    children: recursiveParts(program, fn, s, id),
  };
}

function ifPart(program: Program, fn: FunctionDecl, s: Stmt & { kind: 'if' }, id: string): CodePart {
  const cond = textOf(program, s.cond);
  const otherwise = s.else ? `; otherwise ${s.else.kind === 'if' ? `checks line ${s.else.line}` : `line ${s.else.line}`}` : '';
  const base = selfCalls(fn).length > 0 && selfCallsIn(fn, s).length === 0 && containsReturn(s);
  return {
    id,
    kind: 'if',
    from: s.line,
    to: endLine(program, s),
    title: base ? 'Base case' : `Check ${cond.replace(/\s+/g, ' ')}`,
    text: `${linesText(s.line, endLine(program, s))}: only when ${code(cond)}${otherwise}${base ? ' (the base case: no more calls)' : ''}`,
    children: [...innerParts(program, fn, s.then, id), ...(s.else ? innerParts(program, fn, s.else, `${id}e`) : [])],
  };
}

function containsReturn(s: Stmt): boolean {
  if (s.kind === 'return') return true;
  if (s.kind === 'block') return s.body.some(containsReturn);
  if (s.kind === 'if') return containsReturn(s.then) || (s.else !== null && containsReturn(s.else));
  return false;
}

export function buildCodeMap(program: Program, entry: string): CodeMap | null {
  const fn = program.functions.find((f) => f.name === entry);
  if (!fn) return null;
  const parts: CodePart[] = [];
  const body = fn.body.body;
  let group: Stmt[] = [];
  let sawLoop = false;
  const flush = () => {
    if (group.length === 0) return;
    const from = (group[0] as Stmt).line;
    const to = endLine(program, group.at(-1) as Stmt);
    parts.push({
      id: `p${parts.length + 1}`,
      kind: 'setup',
      from,
      to,
      title: sawLoop ? 'After the loop' : 'Setup',
      text: `${linesText(from, to)}: ${group.map((s) => setupText(program, s)).join('; ')}`,
      children: group.flatMap((s, k) => recursiveParts(program, fn, s, `p${parts.length + 1}.${k + 1}`)),
    });
    group = [];
  };
  body.forEach((s, k) => {
    const id = () => `p${parts.length + 1}`;
    if (isLoop(s)) {
      flush();
      const { text, variable } = loopText(program, s, body.slice(0, k));
      const pid = id();
      parts.push({ id: pid, kind: 'loop', from: s.line, to: endLine(program, s), title: `Loop on ${variable ?? '…'}`, text, loopVar: variable, children: innerParts(program, fn, s.body, pid) });
      sawLoop = true;
    } else if (s.kind === 'if') {
      flush();
      parts.push(ifPart(program, fn, s, id()));
    } else if (s.kind === 'return') {
      flush();
      parts.push(returnPart(program, fn, s, id()));
    } else if (isPrint(s)) {
      flush();
      parts.push({ id: id(), kind: 'print', from: s.line, to: s.line, title: 'Print', text: `Line ${s.line}: prints ${code(printArgs(program, s))}`, children: [] });
    } else if (s.kind === 'decl' || s.kind === 'expr') {
      group.push(s);
    } else if (s.kind !== 'empty') {
      flush();
      parts.push({ id: id(), kind: 'statement', from: s.line, to: endLine(program, s), title: 'Block', text: `${linesText(s.line, endLine(program, s))}: ${code(textOf(program, s).split('\n')[0] ?? '')}`, children: innerParts(program, fn, s, id()) });
    }
  });
  flush();

  const loops: LoopStmt[] = [];
  const walk = (s: Stmt, inLoop: boolean, out: { nested: boolean }) => {
    if (isLoop(s)) {
      loops.push(s);
      if (inLoop) out.nested = true;
    }
    const kids = s.kind === 'block' ? s.body : s.kind === 'if' ? [s.then, ...(s.else ? [s.else] : [])] : isLoop(s) ? [s.body] : [];
    for (const c of kids) walk(c, inLoop || isLoop(s), out);
  };
  const nestedFlag = { nested: false };
  walk(fn.body, false, nestedFlag);
  const firstIf = findFirstIf(fn.body);
  // what it returns: every value it can return ("`mid` or `-1`"), the last one first when several
  const values = [...new Set(findReturns(fn.body).filter((r) => r.value).map((r) => textOf(program, r.value as Expr).replace(/\s+/g, ' ')))];
  return {
    fn: fn.name,
    signature: `${fn.name}(${fn.params.map((p) => `${p.type === 'll' ? 'long long' : p.type} ${p.name}${p.dims ? '[]'.repeat(p.dims.length) : ''}`).join(', ')})`,
    returnType: fn.returnType,
    recursive: selfCalls(fn).length > 0,
    parts,
    loopCount: loops.length,
    nested: nestedFlag.nested,
    firstCheck: firstIf ? textOf(program, firstIf.cond) : null,
    returns: fn.returnType === 'bool' && values.length ? 'true or false' : values.length ? values.join('` or `') : null,
    prints: findPrints(fn.body),
  };
}

function findFirstIf(s: Stmt): (Stmt & { kind: 'if' }) | null {
  if (s.kind === 'if') return s;
  const kids = s.kind === 'block' ? s.body : isLoop(s) ? [s.body] : [];
  for (const c of kids) {
    const f = findFirstIf(c);
    if (f) return f;
  }
  return null;
}

function findReturns(s: Stmt): (Stmt & { kind: 'return' })[] {
  if (s.kind === 'return') return [s];
  const kids = s.kind === 'block' ? s.body : s.kind === 'if' ? [s.then, ...(s.else ? [s.else] : [])] : isLoop(s) ? [s.body] : [];
  return kids.flatMap(findReturns);
}

function findPrints(s: Stmt): boolean {
  if (isPrint(s)) return true;
  const kids = s.kind === 'block' ? s.body : s.kind === 'if' ? [s.then, ...(s.else ? [s.else] : [])] : isLoop(s) ? [s.body] : [];
  return kids.some(findPrints);
}

/** Every part, flattened (a part, then the parts inside it). */
export function flattenParts(parts: readonly CodePart[]): CodePart[] {
  return parts.flatMap((p) => [p, ...flattenParts(p.children)]);
}

/** Code maps of every function, in code order (whole programs: main and its helpers). Part ids and
 * top-level titles carry the function's name ("binarySearch: Loop on low") when there are several. */
export function buildCodeMaps(program: Program): CodeMap[] {
  const several = program.functions.length > 1;
  const tag = (parts: CodePart[], fn: string, top: boolean): CodePart[] =>
    parts.map((p) => ({ ...p, id: several ? `${fn}:${p.id}` : p.id, fn, title: several && top ? `${fn}: ${p.title}` : p.title, children: tag(p.children, fn, false) }));
  return program.functions.flatMap((f) => {
    const map = buildCodeMap(program, f.name);
    return map ? [{ ...map, parts: tag(map.parts, f.name, true) }] : [];
  });
}
