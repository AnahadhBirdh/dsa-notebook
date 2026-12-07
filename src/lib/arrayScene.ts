// The array-pointers scene (PROMPTS-PART30.md, Phase 116): one row of cells for an array or a
// vector, the int variables used as its indexes drawn as pointers, the read / written cells marked,
// and (when two pointers walk toward each other) the part still to check shaded. Pure helpers, so
// the scene, the tests and the narration agree. Guide content: never from the notes.
import type { TraceArray } from '../playground/interpreter';
/** A frame's variables: Variables rows or raw trace variables (both have a name and maybe cells). */
type RowsLike = readonly { name: string; array?: TraceArray }[] | null;

/** The scene draws up to this many cells, then "…" and the array's last cells (TraceArray.tail). */
export const SCENE_CELLS = 40;

export type CellSlot = { kind: 'cell'; index: number; value: string } | { kind: 'gap' };

/** The cells to draw, left to right: the kept cells, then "…" and the last ones of a long array. */
export function sceneCells(a: TraceArray): CellSlot[] {
  const size = a.dims[0] ?? 0;
  const kept = (a.cells[0] ?? []).slice(0, SCENE_CELLS);
  const out: CellSlot[] = kept.map((value, index) => ({ kind: 'cell', index, value }));
  if (size > kept.length) {
    const tail = a.tail ?? [];
    out.push({ kind: 'gap' });
    tail.forEach((value, k) => out.push({ kind: 'cell', index: size - tail.length + k, value }));
  }
  return out;
}

/** Bars fit an array of heights (rain water, histograms, prices); Cells otherwise. */
export function defaultView(name: string, source: string): 'cells' | 'bars' {
  if (/^(height|heights|h)$/i.test(name)) return 'bars';
  const n = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // the code compares two elements of the same array: a[i] < a[j]
  const compare = new RegExp(`\\b${n}\\s*\\[[^\\]]+\\]\\s*(?:<=|>=|<|>|==|!=)\\s*${n}\\s*\\[`);
  return compare.test(source) ? 'bars' : 'cells';
}

/**
 * Two pointers that walk toward each other over the run (left only goes up, right only goes
 * down, and at least one moved): their names, in that order. null: no such pair.
 */
export function convergingPair(frames: readonly RowsLike[], arrayName: string): [string, string] | null {
  const seen = new Map<string, number[]>();
  for (const rows of frames) {
    const a = rows?.find((r) => r.name === arrayName)?.array;
    for (const p of a?.pointers ?? []) {
      const list = seen.get(p.name) ?? [];
      if (list.at(-1) !== p.index) list.push(p.index);
      seen.set(p.name, list);
    }
  }
  const up = (xs: number[]) => xs.every((x, k) => k === 0 || x >= (xs[k - 1] as number));
  const down = (xs: number[]) => xs.every((x, k) => k === 0 || x <= (xs[k - 1] as number));
  const names = [...seen.keys()];
  for (const a of names)
    for (const b of names) {
      if (a === b) continue;
      const xa = seen.get(a) as number[];
      const xb = seen.get(b) as number[];
      if (up(xa) && down(xb) && (xa.length > 1 || xb.length > 1) && (xa[0] as number) < (xb[0] as number)) return [a, b];
    }
  return null;
}

/** The part still to check: the cells from the left pointer to the right one (null: none now). */
export function stillToCheck(a: TraceArray, pair: [string, string] | null): [number, number] | null {
  if (!pair) return null;
  const lo = a.pointers.find((p) => p.name === pair[0])?.index;
  const hi = a.pointers.find((p) => p.name === pair[1])?.index;
  if (lo === undefined || hi === undefined || lo > hi) return null;
  return [lo, hi];
}

/** Pointer colours, in order of first use: --ink, green, orange (then ink again). */
export const POINTER_TONES = ['ink', 'green', 'orange'] as const;

/** Each pointer name's tone, in the order the pointers appear in the run. */
export function pointerTones(frames: readonly RowsLike[], arrayName: string): Map<string, (typeof POINTER_TONES)[number]> {
  const out = new Map<string, (typeof POINTER_TONES)[number]>();
  for (const rows of frames)
    for (const p of rows?.find((r) => r.name === arrayName)?.array?.pointers ?? []) if (!out.has(p.name)) out.set(p.name, POINTER_TONES[out.size % POINTER_TONES.length] as (typeof POINTER_TONES)[number]);
  return out;
}

/** The KEY lines for an array scene with these pointer names. */
export function arrayKey(pointers: string[], shaded: boolean): string[] {
  const lines = ['cell = one element'];
  if (pointers.length) lines.push(`${pointers.map((p) => `↓ ${p}`).join(' / ')} = the index${pointers.length > 1 ? 'es' : ''}`);
  if (shaded) lines.push('shaded = still to check');
  return lines;
}
