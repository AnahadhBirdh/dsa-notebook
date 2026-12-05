// `nested-rows` (docs/UI_V2_4.md section 3, docs/LEARN_MODE.md): a two-level loop as rows of cubes
// on an isometric floor. One row per value of the outer variable, one cube per round of the inner
// loop (carrying the inner variable's value before the update). The rows come from the step's own
// numbers (loop-run: the loop simulator; code-run "iterations": a real run of the code), so every
// count on screen is what the code does.
//
// Beats: row (the outer check is true, the inner variable starts again) · cube (one inner round)
// · end (the inner check is false) · gap (rows not drawn, when there are more than 10) · done (the
// outer check is false). Totals follow the notes: Total = outer + inner iterations.
import type { Beat, KindSpec, Scene, SceneState } from '../types';

export interface NestedRowsRow {
  outer: string;
  /** The inner variable's values, round by round (a long row may list only the first ones). */
  inner: string[];
  /** Rounds of the inner loop in this row (default: inner.length). */
  count?: number;
}

/** Rounds of the inner loop in a row. */
export const roundsOf = (r: NestedRowsRow) => r.count ?? r.inner.length;

export interface NestedRowsParams {
  outerVar: string;
  innerVar: string;
  rows: NestedRowsRow[];
  /** 1-based code lines: outer loop head, inner loop head, inner body. */
  lines?: { outer?: number; inner?: number; body?: number };
}

/** At most this many rows are drawn: more → the first 8, a "⋮" row, then the last one. */
export const MAX_ROWS = 10;
export const KEEP_FIRST_ROWS = 8;
/** More cubes than this in a row → towers of 5. */
export const MAX_FLAT_CUBES = 12;

/** The rows that are drawn (index into params.rows) and where the "⋮" row goes (-1: none). */
export function shownRows(n: number): { rows: number[]; gapAfter: number } {
  if (n <= MAX_ROWS) return { rows: Array.from({ length: n }, (_, k) => k), gapAfter: -1 };
  return { rows: [...Array.from({ length: KEEP_FIRST_ROWS }, (_, k) => k), n - 1], gapAfter: KEEP_FIRST_ROWS - 1 };
}

const rowsOf = (p: Record<string, unknown>) => (Array.isArray(p.rows) ? (p.rows as NestedRowsRow[]) : []);

export const nestedRows: KindSpec = {
  kind: 'nested-rows',
  actions: ['row', 'cube', 'end', 'gap', 'done'],
  anchors: ['floor', 'counter', /^row:\d+$/],
  checkParams: (p) => {
    const out: string[] = [];
    if (typeof p.outerVar !== 'string' || typeof p.innerVar !== 'string') out.push('`outerVar` and `innerVar` are the loop variables');
    const rows = rowsOf(p);
    if (rows.length === 0) out.push('`rows` lists { outer, inner[] }');
    for (const r of rows) if (typeof r.outer !== 'string' || !Array.isArray(r.inner)) out.push('every row has `outer` (text) and `inner` (values)');
    return out;
  },
  initial: (p) => ({
    outerVar: String(p.outerVar),
    innerVar: String(p.innerVar),
    row: -1,
    cube: 0,
    phase: 'start',
    ov: '',
    iv: '',
    first: '',
    count: 0,
    rowSize: 0,
    outer: 0,
    inner: 0,
    total: 0,
    skippedRows: 0,
    skippedInner: 0,
  }),
  apply: (s0, beat, p) => {
    const s: SceneState = { ...s0 };
    const rows = rowsOf(p);
    const a = beat.args ?? {};
    if (beat.do === 'row') {
      const k = Number(a.row ?? 0);
      const r = rows[k];
      s.row = k;
      s.cube = 0;
      s.phase = 'row';
      s.ov = r?.outer ?? '';
      s.first = r?.inner[0] ?? '';
      s.iv = '';
      s.count = 0;
      s.rowSize = r ? roundsOf(r) : 0;
      s.outer = (s.outer as number) + 1;
    } else if (beat.do === 'cube') {
      const r = rows[s.row as number];
      s.iv = r?.inner[s.cube as number] ?? '';
      s.cube = (s.cube as number) + 1;
      s.count = s.cube;
      s.inner = (s.inner as number) + 1;
      s.phase = 'cube';
    } else if (beat.do === 'end') s.phase = 'end';
    else if (beat.do === 'gap') {
      const from = Number(a.from ?? 0);
      const to = Number(a.to ?? -1);
      const skipped = rows.slice(from, to + 1);
      s.skippedRows = skipped.length;
      s.skippedInner = skipped.reduce((n, r) => n + roundsOf(r), 0);
      s.outer = (s.outer as number) + skipped.length;
      s.inner = (s.inner as number) + (s.skippedInner as number);
      s.phase = 'gap';
      s.ov = `${skipped[0]?.outer ?? ''} … ${skipped[skipped.length - 1]?.outer ?? ''}`;
    } else if (beat.do === 'done') s.phase = 'done';
    s.total = (s.outer as number) + (s.inner as number);
    return s;
  },
};

/** The beats (with their sentences and code lines) for these rows. */
export function nestedRowsBeats(p: NestedRowsParams): Beat[] {
  const o = p.outerVar;
  const v = p.innerVar;
  const L = p.lines ?? {};
  const beats: Beat[] = [];
  const { rows, gapAfter } = shownRows(p.rows.length);
  rows.forEach((k, idx) => {
    const r = p.rows[k] as NestedRowsRow;
    beats.push({
      do: 'row',
      at: `row:${idx}`,
      args: { row: k },
      line: L.outer,
      say: roundsOf(r) && r.inner.length ? `**${o} = {ov}**: the outer check is true, so a new row starts. ${v} starts again at **{first}**.` : `**${o} = {ov}**: the outer check is true, so a new row starts.`,
    });
    for (let c = 0; c < roundsOf(r); c++)
      beats.push({
        do: 'cube',
        at: `row:${idx}`,
        line: L.body,
        say: c < r.inner.length ? `${v} = **{iv}**: one round of the inner loop. Row ${o} = {ov} has **{count}** so far.` : `One more round of the inner loop. Row ${o} = {ov} has **{count}** so far.`,
      });
    beats.push({
      do: 'end',
      at: `row:${idx}`,
      line: L.inner,
      say: roundsOf(r) ? `The inner check is false: row ${o} = {ov} is done with **{count}** rounds. Inner loop so far: **{inner}**.` : `The inner check is false at once: no rounds in row ${o} = {ov}.`,
    });
    if (idx === gapAfter) {
      beats.push({
        do: 'gap',
        at: 'floor',
        args: { from: KEEP_FIRST_ROWS, to: p.rows.length - 2 },
        line: L.outer,
        say: `Rows ${o} = {ov} work the same way: **{skippedRows}** more rows with **{skippedInner}** inner rounds, counted but not drawn.`,
      });
    }
  });
  beats.push({ do: 'done', at: 'counter', line: L.outer, say: `The outer check is false, so the loops stop. Outer loop: **{outer}**, inner loop: **{inner}**, total: **{total}** iterations.` });
  return beats;
}

/** A whole nested-rows scene for these rows. */
export function nestedRowsScene(p: NestedRowsParams): Scene {
  return { kind: 'nested-rows', params: p as unknown as Record<string, unknown>, beats: nestedRowsBeats(p) };
}
