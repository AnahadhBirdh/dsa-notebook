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
import { fillCheck, type FilledCheck } from '../../lib/loopCheck';

export interface NestedRowsRow {
  outer: string;
  /** The inner variable's values, round by round (a long row may list only the first ones). */
  inner: string[];
  /** Rounds of the inner loop in this row (default: inner.length). */
  count?: number;
  /** The inner variable's value that made its check false (ends the row). */
  end?: string;
}

/** Rounds of the inner loop in a row. */
export const roundsOf = (r: NestedRowsRow) => r.count ?? r.inner.length;

export interface NestedRowsParams {
  outerVar: string;
  innerVar: string;
  rows: NestedRowsRow[];
  /** 1-based code lines: outer loop head, inner loop head, inner body. */
  lines?: { outer?: number; inner?: number; body?: number };
  /** The loops started more than once (a function called twice): the rows are the 1st of `starts`. */
  starts?: number;
  /** The inner loop's real check, for sentences like "j = 6: 6 < 8 is true, so print("Hello2")
   * runs. Round 7 of 8 for i = 8." (PROMPTS-PART28.md item 10). Without it: plainer sentences. */
  check?: {
    /** "j<2^i" */
    cond: string;
    /** "print(\"Hello2\")"; null: "the loop body". */
    body: string | null;
    /** The inner update counts up by 1 (j++): an unknown bound can be read from the end value. */
    countsUp: boolean;
    /** Other values the check may use (N = 16). */
    values: Record<string, string>;
  };
}

/** The inner check for one value of the inner variable in row r (null: cannot be filled in). */
export function rowCheck(p: NestedRowsParams, r: NestedRowsRow, value: string): FilledCheck | null {
  const c = p.check;
  if (!c) return null;
  const vals: Record<string, string> = { ...c.values, [p.outerVar]: r.outer, [p.innerVar]: value };
  const found = fillCheck(c.cond, vals);
  if (found) return found;
  // "j<=p" with p unknown: a loop that counts up by 1 stops at p + 1 (<=) or at p (<)
  const m = /^\s*(\w+)\s*(<=|<)\s*([A-Za-z_]\w*)\s*$/.exec(c.cond);
  if (!m || !c.countsUp || r.end === undefined || !/^-?\d+$/.test(r.end) || m[1] !== p.innerVar) return null;
  const bound = m[2] === '<=' ? Number(r.end) - 1 : Number(r.end);
  const named = fillCheck(c.cond, { ...vals, [m[3] as string]: String(bound) });
  return named ? { ...named, text: named.text.replace(new RegExp(`(${m[2]}) ${bound}$`), `$1 ${m[3]} = ${bound}`) } : null;
}

/** At most this many rows are drawn: more → the first 8, a "⋮" row, then the last one. */
export const MAX_ROWS = 10;
export const KEEP_FIRST_ROWS = 8;
/** More cubes than this in the longest row → every row stacks in towers of 5 (Part 28 item 9). */
export const MAX_FLAT_CUBES = 24;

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
    const body = p.check?.body ? p.check.body : 'the loop body';
    for (let c = 0; c < roundsOf(r); c++) {
      const value = r.inner[c];
      const check = value !== undefined ? rowCheck(p, r, value) : null;
      beats.push({
        do: 'cube',
        at: `row:${idx}`,
        line: L.body,
        say: check
          ? `${v} = **${value}**: ${check.text} is true, so ${body} runs. Round ${c + 1} of ${roundsOf(r)} for ${o} = ${r.outer}.`
          : c < r.inner.length
            ? `${v} = **{iv}**: one round of the inner loop. Row ${o} = {ov} has **{count}** so far.`
            : `One more round of the inner loop. Row ${o} = {ov} has **{count}** so far.`,
      });
    }
    const endCheck = r.end !== undefined ? rowCheck(p, r, r.end) : null;
    beats.push({
      do: 'end',
      at: `row:${idx}`,
      line: L.inner,
      say: endCheck
        ? roundsOf(r)
          ? `${v} = **${r.end}**: ${endCheck.text} is false, so row ${o} = {ov} is done with **{count}** round${roundsOf(r) === 1 ? '' : 's'}. Inner loop so far: **{inner}**.`
          : `${v} = **${r.end}**: ${endCheck.text} is false at once: no rounds in row ${o} = {ov}.`
        : roundsOf(r)
          ? `The inner check is false: row ${o} = {ov} is done with **{count}** rounds. Inner loop so far: **{inner}**.`
          : `The inner check is false at once: no rounds in row ${o} = {ov}.`,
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
