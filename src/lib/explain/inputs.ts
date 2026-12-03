// "Explain my code" inputs (docs/EXPLAIN_MY_CODE.md "Inputs"): small defaults so the animation is
// short (N = 6, M = 4, others 3; arrays of 6 values in 1…9; a search key that is in the array), and
// which parameters are DATA rather than sizes (for the complexity measurement).

import type { FunctionDecl, Program } from '../../playground/ast';
import { expressionsIn, isVar } from './astTools';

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

/** Default inputs for the entry function. `random` returns a number in [0, 1). */
export function defaultInputs(program: Program, entry: string, random: () => number = Math.random): Record<string, string> {
  const fn = program.functions.find((f) => f.name === entry);
  if (!fn) return {};
  const keys = keyParams(fn);
  const sizeName = fn.params.find((p) => !p.dims && (p.name === 'N' || p.name === 'n'))?.name;
  const length = sizeName ? sizeDefault(sizeName) : 6;
  const out: Record<string, string> = {};
  let firstArray: number[] | null = null;
  for (const p of fn.params) {
    if (p.dims?.length === 2) {
      const rows = Array.from({ length: 3 }, () => Array.from({ length: 3 }, () => 1 + Math.floor(random() * 9)));
      out[p.name] = JSON.stringify(rows);
    } else if (p.dims) {
      const values = Array.from({ length }, () => 1 + Math.floor(random() * 9));
      firstArray ??= values;
      out[p.name] = values.join(', ');
    }
  }
  for (const p of fn.params) {
    if (p.dims) continue;
    if (keys.has(p.name) && firstArray) out[p.name] = String(firstArray[Math.floor(random() * firstArray.length)] ?? firstArray[0]);
    else out[p.name] = p.type === 'bool' ? 'true' : String(sizeDefault(p.name));
  }
  return out;
}
