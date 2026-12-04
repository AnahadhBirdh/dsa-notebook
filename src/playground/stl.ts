// v4-stl runtime values (docs/STL_V4.md "Language features"): vector, pair, map / unordered_map,
// set / unordered_set, iterators. The interpreter compiles the code; this module holds the values
// and what every operation does to them, with C++'s value semantics (a container is copied when it
// is assigned or passed by value; `&` shares it).
//
// Memory (docs/STL_V4.md "Space"): every container counts its elements × the element's bytes
// (int 4 B, long long 8 B, pair<int, int> 8 B; the container's own overhead is not counted) as
// auxiliary memory while it is alive, through `memHook`. A container the run receives as its input,
// or returns as its output, is not counted.
//
// Unordered containers keep insertion order here (a real compiler's hash table has its own order:
// the interpreter warns when a program prints while iterating one).

import type { StlType, ValType } from '../lang/ir';
import { isStl } from '../lang/ir';
import { formatValue, type RuntimeType } from './format';

export interface VecV {
  t: 'vec';
  data: unknown[];
  /** The capacity, as a real vector grows it (doubling on push_back past it): for the picture. */
  cap: number;
  type: StlType & { k: 'vector' };
  /** Counted as auxiliary memory, and how many bytes it counts now. */
  cnt: boolean;
  bytes: number;
}

export interface PairV {
  t: 'pair';
  a: unknown;
  b: unknown;
}

export interface MapV {
  t: 'map';
  type: StlType & { k: 'map' | 'umap' };
  /** Normalised key → the entry (a pair: first = key, second = value), so `auto& p : m` can change it. */
  m: Map<unknown, PairV>;
  /** Sorted keys (map), rebuilt after a change. */
  sorted: PairV[] | null;
  cnt: boolean;
  bytes: number;
}

export interface SetV {
  t: 'set';
  type: StlType & { k: 'set' | 'uset' };
  m: Map<unknown, unknown>;
  sorted: unknown[] | null;
  cnt: boolean;
  bytes: number;
}

export type Container = VecV | MapV | SetV;

/** An iterator: a position in a vector, or an element of a set / map (`key` undefined = end()). */
export interface IterV {
  t: 'it';
  c: Container;
  /** vector: the index (size = end()). */
  i: number;
  /** set / map: the normalised key (END = end()). */
  key: unknown;
}

export const END = Symbol('end');

export interface ClassV {
  t: 'obj';
  name: string;
}

export type Obj = VecV | PairV | MapV | SetV | IterV | ClassV;

export const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && 't' in v;

// ---------- memory ----------

/** Set by the interpreter: adds bytes to the auxiliary memory in use. */
export const memHook = { add: (bytes: number): void => void bytes, counting: true };

export function bytesOf(t: ValType): number {
  if (!isStl(t)) return t === 'int' ? 4 : t === 'll' || t === 'double' ? 8 : t === 'void' ? 0 : 1;
  if (t.k === 'pair') return bytesOf(t.a) + bytesOf(t.b);
  return 0; // a nested container counts its own elements
}

export function entryBytes(t: StlType): number {
  switch (t.k) {
    case 'vector':
      return bytesOf(t.of);
    case 'map':
    case 'umap':
      return bytesOf(t.key) + bytesOf(t.val);
    case 'set':
    case 'uset':
      return bytesOf(t.key);
    default:
      return 0;
  }
}

export function grow(c: Container, elements: number): void {
  const d = elements * entryBytes(c.type);
  if (d === 0) return;
  c.bytes += d;
  if (c.cnt) memHook.add(d);
}

/** The container (and the containers inside it) stop counting: it went out of scope, or it is the output. */
export function release(v: unknown): void {
  if (!isObj(v)) return;
  if (v.t === 'vec' || v.t === 'map' || v.t === 'set') {
    if (v.cnt) {
      memHook.add(-v.bytes);
      v.cnt = false;
    }
    if (v.t === 'vec' && isStl(v.type.of)) for (const x of v.data) release(x);
    if (v.t === 'map' && isStl(v.type.val)) for (const e of v.m.values()) release(e.b);
  } else if (v.t === 'pair') {
    release(v.a);
    release(v.b);
  }
}

// ---------- making values ----------

export function zeroOf(t: ValType): unknown {
  if (!isStl(t)) return t === 'll' ? 0n : t === 'bool' ? false : 0;
  return make(t);
}

export function make(t: StlType, counted = memHook.counting): Obj {
  switch (t.k) {
    case 'vector':
      return { t: 'vec', data: [], cap: 0, type: t, cnt: counted, bytes: 0 };
    case 'pair':
      return { t: 'pair', a: zeroOf(t.a), b: zeroOf(t.b) };
    case 'map':
    case 'umap':
      return { t: 'map', type: t, m: new Map(), sorted: null, cnt: counted, bytes: 0 };
    case 'set':
    case 'uset':
      return { t: 'set', type: t, m: new Map(), sorted: null, cnt: counted, bytes: 0 };
    case 'class':
      return { t: 'obj', name: t.name };
  }
}

/** A deep copy (C++ copies containers and pairs by value). The copy counts its own memory. */
export function copy(v: unknown, counted = memHook.counting): unknown {
  if (!isObj(v)) return v;
  switch (v.t) {
    case 'vec': {
      const out: VecV = { t: 'vec', data: v.data.map((x) => copy(x, counted)), cap: v.data.length, type: v.type, cnt: counted, bytes: 0 };
      grow(out, out.data.length);
      return out;
    }
    case 'pair':
      return { t: 'pair', a: copy(v.a, counted), b: copy(v.b, counted) };
    case 'map': {
      const out: MapV = { t: 'map', type: v.type, m: new Map(), sorted: null, cnt: counted, bytes: 0 };
      for (const [k, e] of v.m) out.m.set(k, { t: 'pair', a: e.a, b: copy(e.b, counted) });
      grow(out, out.m.size);
      return out;
    }
    case 'set': {
      const out: SetV = { t: 'set', type: v.type, m: new Map(v.m), sorted: null, cnt: counted, bytes: 0 };
      grow(out, out.m.size);
      return out;
    }
    default:
      return v.t === 'it' ? { ...v } : v;
  }
}

/** How many elements a copy touches (the cost model: a copy is O(size)). */
export function sizeOf(v: unknown): number {
  if (!isObj(v)) return 1;
  if (v.t === 'vec') return v.data.reduce<number>((s, x) => s + (isObj(x) ? sizeOf(x) : 1), 0);
  if (v.t === 'map' || v.t === 'set') return v.m.size;
  return 1;
}

// ---------- keys and comparison ----------

/** The key a hash table / tree stores: numbers as they are, long long as bigint, pairs as text. */
export function norm(v: unknown): unknown {
  if (isObj(v) && v.t === 'pair') return `(${String(norm(v.a))},${String(norm(v.b))})`;
  if (typeof v === 'boolean') return v ? 1 : 0;
  return v;
}

/** C++'s < for values of the same type (numbers, pairs: first, then second; vectors: lexicographic). */
export function compare(a: unknown, b: unknown): number {
  if (typeof a === 'bigint' && typeof b === 'bigint') return a < b ? -1 : a > b ? 1 : 0;
  if (typeof a === 'number' && typeof b === 'number') return a < b ? -1 : a > b ? 1 : 0;
  if (typeof a === 'boolean' || typeof b === 'boolean') return Number(a) - Number(b);
  if (isObj(a) && isObj(b)) {
    if (a.t === 'pair' && b.t === 'pair') return compare(a.a, b.a) || compare(a.b, b.b);
    if (a.t === 'vec' && b.t === 'vec') {
      for (let k = 0; k < Math.min(a.data.length, b.data.length); k++) {
        const c = compare(a.data[k], b.data[k]);
        if (c) return c;
      }
      return a.data.length - b.data.length;
    }
  }
  if (typeof a === 'bigint' || typeof b === 'bigint') return compare(BigInt(a as number), BigInt(b as number));
  return 0;
}

export function equal(a: unknown, b: unknown): boolean {
  if (isObj(a) && isObj(b)) {
    if (a.t === 'it' && b.t === 'it') return a.c === b.c && a.i === b.i && a.key === b.key;
    if (a.t === 'map' && b.t === 'map') return a.m.size === b.m.size && [...a.m].every(([k, e]) => b.m.has(k) && equal(e.b, b.m.get(k)?.b));
    if (a.t === 'set' && b.t === 'set') return a.m.size === b.m.size && [...a.m.keys()].every((k) => b.m.has(k));
    return compare(a, b) === 0 && (a.t !== 'vec' || (b.t === 'vec' && a.data.length === b.data.length));
  }
  return a === b;
}

/** Set / map elements in iteration order: sorted (set, map) or insertion order (unordered). */
export function ordered(c: MapV): PairV[];
export function ordered(c: SetV): unknown[];
export function ordered(c: MapV | SetV): unknown[] {
  if (c.t === 'map') {
    if (c.type.k === 'umap') return [...c.m.values()];
    c.sorted ??= [...c.m.values()].sort((x, y) => compare(x.a, y.a));
    return c.sorted;
  }
  if (c.type.k === 'uset') return [...c.m.values()];
  c.sorted ??= [...c.m.values()].sort(compare);
  return c.sorted;
}

/** The elements an iterator range [first, last) covers (both from the same container). */
export function rangeValues(first: IterV, last: IterV): unknown[] {
  const c = first.c;
  if (c.t === 'vec') return c.data.slice(first.i, last.i);
  const all = c.t === 'map' ? ordered(c) : ordered(c);
  const pos = (it: IterV) => (it.key === END ? all.length : all.findIndex((x) => norm(c.t === 'map' ? (x as PairV).a : x) === it.key));
  return all.slice(pos(first), pos(last));
}

/** The position of a set / map iterator in iteration order (for ++ and distance). */
export function iterIndex(it: IterV): number {
  const c = it.c;
  if (c.t === 'vec') return it.i;
  if (it.key === END) return c.m.size;
  const all = c.t === 'map' ? ordered(c).map((e) => norm(e.a)) : ordered(c).map(norm);
  return all.indexOf(it.key);
}

export function iterAt(c: Container, index: number): IterV {
  if (c.t === 'vec') return { t: 'it', c, i: index, key: undefined };
  const all = c.t === 'map' ? ordered(c).map((e) => norm(e.a)) : ordered(c).map(norm);
  return { t: 'it', c, i: 0, key: index >= all.length ? END : all[index] };
}

// ---------- text ----------

/** "[1, 2, 3]", "{1: 2, 3: 1}", "(1, 3)" for the Variables panel (first 12 elements). */
export function valueText(v: unknown, t: ValType, max = 12): string {
  if (!isStl(t)) return v === undefined ? '—' : formatValue(v, t as RuntimeType);
  if (!isObj(v)) return '—';
  const more = (n: number) => (n > max ? ', …' : '');
  switch (v.t) {
    case 'vec':
      return `[${v.data.slice(0, max).map((x) => valueText(x, (t as StlType & { k: 'vector' }).of, 6)).join(', ')}${more(v.data.length)}]`;
    case 'pair': {
      const pt = t as StlType & { k: 'pair' };
      return `(${valueText(v.a, pt.a)}, ${valueText(v.b, pt.b)})`;
    }
    case 'map': {
      const mt = v.type;
      return `{${ordered(v).slice(0, max).map((e) => `${valueText(e.a, mt.key)}: ${valueText(e.b, mt.val, 6)}`).join(', ')}${more(v.m.size)}}`;
    }
    case 'set':
      return `{${ordered(v).slice(0, max).map((x) => valueText(x, v.type.key)).join(', ')}${more(v.m.size)}}`;
    case 'it':
      return v.c.t === 'vec' ? (v.i >= v.c.data.length ? 'end()' : `→ [${v.i}]`) : v.key === END ? 'end()' : `→ ${String(v.key)}`;
    default:
      return v.name;
  }
}

/** A returned value, LeetCode style: [0,1], [[1,2],[3,4]], true. */
export function leetcodeText(v: unknown, t: ValType): string {
  if (!isStl(t)) return t === 'bool' ? (v ? 'true' : 'false') : formatValue(v, t as RuntimeType);
  if (!isObj(v)) return '';
  switch (v.t) {
    case 'vec':
      return `[${v.data.map((x) => leetcodeText(x, (t as StlType & { k: 'vector' }).of)).join(',')}]`;
    case 'pair': {
      const pt = t as StlType & { k: 'pair' };
      return `[${leetcodeText(v.a, pt.a)},${leetcodeText(v.b, pt.b)}]`;
    }
    case 'map':
      return `{${ordered(v).map((e) => `${leetcodeText(e.a, v.type.key)}:${leetcodeText(e.b, v.type.val)}`).join(',')}}`;
    case 'set':
      return `[${ordered(v).map((x) => leetcodeText(x, v.type.key)).join(',')}]`;
    default:
      return valueText(v, t);
  }
}

/** The element type of what a range-for walks: vector<T> → T, set<K> → K, map<K, V> → pair<K, V>. */
export function elementType(t: StlType): ValType | null {
  switch (t.k) {
    case 'vector':
      return t.of;
    case 'set':
    case 'uset':
      return t.key;
    case 'map':
    case 'umap':
      return { k: 'pair', a: t.key, b: t.val };
    default:
      return null;
  }
}

export const sameType = (a: ValType, b: ValType): boolean => JSON.stringify(a) === JSON.stringify(b);
