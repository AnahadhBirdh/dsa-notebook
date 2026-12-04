// "Explain my code" inputs (docs/EXPLAIN_MY_CODE.md "Inputs"): small defaults so the animation is
// short (N = 6, M = 4, others 3; arrays of 6 values in 1…9; a search key that is in the array), and
// which parameters are DATA rather than sizes (for the complexity measurement).

import type { FunctionDecl, Program } from '../../playground/ast';
import { sizeRoles } from '../../analysis/roles';
import { expressionsIn, isVar, rangeShapes } from './astTools';

export const INPUT_TIP = 'Small inputs make a clearer animation. The complexity is worked out for all N.';

/** Scalar parameters compared with an array element (`arr[i] == k`): a search key, not a size. */
export function keyParams(fn: FunctionDecl): Set<string> {
  const scalars = new Set(fn.params.filter((p) => !p.dims).map((p) => p.name));
  const keys = new Set<string>();
  for (const e of expressionsIn(fn.body)) {
    if (e.kind !== 'binary' || (e.op !== '==' && e.op !== '!=')) continue;
    for (const [a, b] of [
      [e.left, e.right],
      [e.right, e.left],
    ] as const) {
      if (a.kind === 'index' && isVar(b) && scalars.has(b.name)) keys.add(b.name);
    }
  }
  return keys;
}

/** For the analyzer: arrays get random values, a search key a value that is not in them (worst case). */
export function dataInputs(program: Program, entry: string): Record<string, string[]> {
  const fn = program.functions.find((f) => f.name === entry);
  if (!fn) return {};
  const out: Record<string, string[]> = {};
  for (const p of fn.params) if (p.dims) out[p.name] = ['random'];
  for (const k of keyParams(fn)) out[k] = ['missing'];
  return out;
}

export const sizeDefault = (name: string): number => (name === 'N' || name === 'n' ? 6 : name === 'M' || name === 'm' ? 4 : 3);

/** Default inputs for the entry function, by role (docs/COMPLEXITY.md): sizes 6 (M 4), a range
 * lo = 0 … hi = 5, arrays of that many values in 1…9, a search key that is in the array, a bound k ≤ n
 * half of it, other values 3. `random` returns a number in [0, 1). */
export function defaultInputs(program: Program, entry: string, random: () => number = Math.random): Record<string, string> {
  const fn = program.functions.find((f) => f.name === entry);
  if (!fn) return {};
  const roles = sizeRoles(fn);
  const keys = keyParams(fn);
  const value = (name: string) => {
    if (roles.range && name === roles.range.lo) return 0;
    if (roles.range && name === roles.range.hi) return 5;
    if (roles.sizes.includes(name)) return roles.letters.get(name) === 'M' ? 4 : 6;
    const owner = roles.bounded.get(name);
    if (owner) return 3;
    return sizeDefault(name);
  };
  const lengthOf = (array: string) => {
    const p = roles.arrayLength.get(array);
    if (!p) return 6;
    return roles.range && p === roles.range.hi ? value(p) + 1 : value(p);
  };
  const out: Record<string, string> = {};
  let firstArray: number[] | null = null;
  for (const p of fn.params) {
    if (p.stl && !(p.stl.k === 'vector' && p.type !== 'void')) {
      // a vector of pairs: a few intervals; a map / set: empty (LeetCode syntax)
      out[p.name] = p.stl.k === 'vector' ? '[[1,3],[8,10],[2,6],[15,18]]' : '[]';
      continue;
    }
    if (p.dims?.length === 2) {
      const rows = Array.from({ length: 3 }, () => Array.from({ length: 3 }, () => 1 + Math.floor(random() * 9)));
      out[p.name] = JSON.stringify(rows);
    } else if (p.dims) {
      const values = Array.from({ length: lengthOf(p.name) }, () => 1 + Math.floor(random() * 9));
      // a binary search needs its array in order
      if (rangeShapes(fn).length > 0) values.sort((a, b) => a - b);
      firstArray ??= values;
      out[p.name] = values.join(', ');
    }
  }
  for (const p of fn.params) {
    if (p.dims || p.stl) continue;
    if (keys.has(p.name) && firstArray) out[p.name] = String(firstArray[Math.floor(random() * firstArray.length)] ?? firstArray[0]);
    else out[p.name] = p.type === 'bool' ? 'true' : String(value(p.name));
  }
  return out;
}
