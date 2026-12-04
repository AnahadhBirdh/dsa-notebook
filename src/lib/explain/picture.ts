// "Explain my code", part 3: which picture to draw (docs/EXPLAIN_MY_CODE.md "Choosing the
// picture"). Deterministic: per top-level part, the first rule that matches wins.

import type { Expr, FunctionDecl, Program, StlType, Stmt } from '../../playground/ast';
import { allExpressions, allStatements, expressionsIn, isLoop, isNum, isVar, loopShape, rangeShapes, selfCalls, type LoopStmt, type RangeShape } from './astTools';
import type { CodePart } from './codeMap';

export type Picture = 'range-cells' | 'call-stack' | 'vector-cells' | 'hash-table' | 'sorted-row' | 'pair-box' | 'iterations-table' | 'array-cells' | 'value-bar' | 'value-track' | 'step-list';

export const PICTURE_NAMES: Record<Picture, string> = {
  'range-cells': 'range on array cells',
  'call-stack': 'call stack',
  'vector-cells': 'vector (size and capacity)',
  'hash-table': 'hash table',
  'sorted-row': 'sorted keys',
  'pair-box': 'pair',
  'iterations-table': 'iteration table',
  'array-cells': 'array cells',
  'value-bar': 'value bar',
  'value-track': 'value track',
  'step-list': 'step list',
};

/** The loop statements that make up a part (a loop part: its loop; else the loops inside it). */
function loopsOfPart(fn: FunctionDecl, part: CodePart): LoopStmt[] {
  return allStatements(fn.body).filter((s): s is LoopStmt => isLoop(s) && s.line >= part.from && s.line <= part.to);
}

function indexesWithVar(loop: LoopStmt, v: string): boolean {
  const exprs: Expr[] = [...expressionsIn(loop.body), ...(loop.cond ? allExpressions(loop.cond) : [])];
  return exprs.some((e) => e.kind === 'index' && isVar(e.index, v));
}

/**
 * v4-stl (docs/STL_V4.md "Pictures"): the container this part works on, and its picture. A hash
 * container first (its lookups are the point), then a sorted map / set, then a vector the part
 * changes (push_back, insert, erase: size, capacity and shifting are the point), then a pair.
 */
export function containerOfPart(fn: FunctionDecl, part: CodePart): { picture: Picture; name: string } | null {
  const types = new Map<string, StlType>();
  for (const p of fn.params) if (p.stl) types.set(p.name, p.stl);
  for (const s of allStatements(fn.body)) if (s.kind === 'decl' && s.stl) for (const d of s.decls) types.set(d.name, s.stl);
  if (types.size === 0) return null;
  const inPart = allStatements(fn.body).filter((s) => s.line >= part.from && s.line <= part.to);
  const used = new Map<string, Set<string>>();
  const note = (name: string, op: string) => used.set(name, (used.get(name) ?? new Set()).add(op));
  for (const s of inPart) {
    for (const e of expressionsIn(s)) {
      if (e.kind === 'method' && isVar(e.obj) && types.has(e.obj.name)) note(e.obj.name, e.name);
      if (e.kind === 'index' && isVar(e.array) && types.has(e.array.name)) note(e.array.name, '[]');
      if (e.kind === 'member' && isVar(e.obj) && types.get(e.obj.name)?.k === 'pair') note(e.obj.name, '.');
    }
  }
  const pick = (kinds: string[], ops: ((o: Set<string>) => boolean) | null) => [...used].find(([n, o]) => kinds.includes(types.get(n)?.k ?? '') && (!ops || ops(o)))?.[0] ?? null;
  const hash = pick(['umap', 'uset'], null);
  if (hash) return { picture: 'hash-table', name: hash };
  const sorted = pick(['map', 'set'], null);
  if (sorted) return { picture: 'sorted-row', name: sorted };
  const vec = pick(['vector'], (o) => ['push_back', 'emplace_back', 'insert', 'erase', 'pop_back'].some((x) => o.has(x)));
  if (vec) return { picture: 'vector-cells', name: vec };
  const pair = pick(['pair'], null);
  if (pair) return { picture: 'pair-box', name: pair };
  return null;
}

/** The picture for one top-level part. */
export function choosePicture(part: CodePart, program: Program, entry: string): Picture {
  const fn = program.functions.find((f) => f.name === (part.fn ?? entry));
  if (!fn) return 'step-list';
  if (rangeOfPart(fn, part)) return 'range-cells';
  if (selfCalls(fn).length > 0) return 'call-stack';
  const container = containerOfPart(fn, part);
  if (container) return container.picture;
  const loops = loopsOfPart(fn, part);
  const outer = loops[0];
  if (!outer) return 'step-list';
  if (loops.some((l) => allStatements(l.body).some(isLoop))) return 'iterations-table';
  const body = fn.body.body;
  const k = body.indexOf(outer as Stmt);
  const shape = loopShape(outer, k >= 0 ? body.slice(0, k) : []);
  const v = shape.variable;
  if (v && indexesWithVar(outer, v)) return 'array-cells';
  const u = shape.update?.kind;
  // multiplied or divided, and the value really moves (0 × 2 stays 0: a value track shows that better)
  const stuck = u === 'mul' && ((isNum(shape.start) && shape.start.value === 0) || (isNum(shape.start) && shape.start.value === 1 && isVar(shape.update?.amount ?? null, v ?? '')));
  if ((u === 'mul' || u === 'div') && !stuck) return 'value-bar';
  return 'value-track';
}

/**
 * The picture for each top-level part. Parts without a loop (setup, return) show the picture of
 * the nearest loop part before them (else after them), so the picture does not jump around.
 */
/** A binary-search range in this part (its loop), or the whole recursive function on a range. */
function rangeOfPart(fn: FunctionDecl, part: CodePart): RangeShape | null {
  return rangeShapes(fn).find((r) => r.recursive || (r.line >= part.from && r.line <= part.to)) ?? null;
}

export function picturesFor(parts: readonly CodePart[], program: Program, entry: string): Picture[] {
  // several functions: each function's parts on their own
  const fns = [...new Set(parts.map((p) => p.fn ?? entry))];
  if (fns.length > 1) {
    const out: Picture[] = parts.map(() => 'step-list');
    for (const f of fns) {
      const mine = parts.map((p, k) => [p, k] as const).filter(([p]) => (p.fn ?? entry) === f);
      const pics = picturesFor(
        mine.map(([p]) => p),
        program,
        entry,
      );
      mine.forEach(([, k], j) => (out[k] = pics[j] ?? 'step-list'));
    }
    return out;
  }
  const own = parts.map((p) => choosePicture(p, program, entry));
  if (own.includes('call-stack')) return own.map(() => 'call-stack');
  const hasLoop = own.map((pic) => pic !== 'step-list');
  if (!hasLoop.some(Boolean)) return own;
  return own.map((pic, k) => {
    if (hasLoop[k]) return pic;
    for (let j = k - 1; j >= 0; j--) if (hasLoop[j]) return own[j] as Picture;
    for (let j = k + 1; j < own.length; j++) if (hasLoop[j]) return own[j] as Picture;
    return pic;
  });
}

/** The program's main picture (the one the fixtures name): recursion, else the first loop's. */
export function mainPicture(parts: readonly CodePart[], program: Program, entry: string): Picture {
  const all = picturesFor(parts, program, entry);
  return all.find((p) => p !== 'step-list') ?? 'step-list';
}

/** What a picture needs to know about its part's loop (read from the syntax tree). */
export interface PictureFacts {
  picture: Picture;
  /** The part's (outer) loop: its line and variable. */
  loopLine: number | null;
  variable: string | null;
  /** The loop's bound as written when it is a number or a variable (`N`, `10`), else null. */
  bound: string | null;
  /** Iteration table: the inner loop. */
  inner: { line: number; variable: string | null } | null;
  /** Arrays indexed with the loop variable (array cells: these first). */
  arrays: string[];
  /** The variable gets smaller each round (÷, −): a value bar measures it against its start. */
  shrinks: boolean;
  /** Binary search: the range's variables and the array. */
  range: RangeShape | null;
  /** v4: the container the picture draws. */
  container: string | null;
}

export function pictureFacts(part: CodePart, picture: Picture, program: Program, entry: string): PictureFacts {
  const fn = program.functions.find((f) => f.name === (part.fn ?? entry));
  const range = fn ? rangeOfPart(fn, part) : null;
  const container = fn ? (containerOfPart(fn, part)?.name ?? null) : null;
  const none: PictureFacts = { picture, loopLine: range && !range.recursive ? range.line : null, variable: null, bound: null, inner: null, arrays: range?.array ? [range.array] : [], shrinks: false, range, container };
  if (!fn) return none;
  const outer = loopsOfPart(fn, part)[0];
  if (!outer) return none;
  const body = fn.body.body;
  const k = body.indexOf(outer as Stmt);
  const shape = loopShape(outer, k >= 0 ? body.slice(0, k) : []);
  const b = shape.relation?.bound;
  const bound = b && (b.kind === 'var' || b.kind === 'num') ? (b.kind === 'var' ? b.name : String(b.value)) : null;
  const innerLoop = allStatements(outer.body).find(isLoop);
  const innerBody = outer.body.kind === 'block' ? outer.body.body : [outer.body];
  const ik = innerLoop ? innerBody.indexOf(innerLoop as Stmt) : -1;
  const inner = innerLoop ? { line: innerLoop.line, variable: loopShape(innerLoop, ik >= 0 ? innerBody.slice(0, ik) : []).variable } : null;
  const v = shape.variable;
  const arrays = v
    ? [...new Set([...expressionsIn(outer.body), ...(outer.cond ? allExpressions(outer.cond) : [])].flatMap((e) => (e.kind === 'index' && isVar(e.index, v) && isVar(e.array) ? [e.array.name] : [])))]
    : [];
  const shrinks = shape.update?.kind === 'div' || shape.update?.kind === 'sub';
  return { picture, loopLine: outer.line, variable: v, bound, inner, arrays, shrinks, range, container };
}
