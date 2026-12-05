// nested-rows golden (docs/UI_V2_4.md section 3): outer / inner / total for the seven Class 4
// steps, from the steps' own numbers (loop simulator, or a real run of the code).
import { describe, expect, it } from 'vitest';
import { run } from '../../playground/interpreter';
import { argStrings, buildCodeRun, DIAGRAM_RUNAWAY, usesRunAs } from '../../lib/codeRun';
import { rowsFromLoopRun, rowsFromTable, usesNestedRows } from '../../lib/nestedRows';
import { langOfTag } from '../../lang';
import type { CodeRunDiagram, Lesson, LoopRunDiagram, Step } from '../../types/lesson';
import { runScene } from '../engine';
import { nestedRowsScene, shownRows, type NestedRowsParams } from './machine';

const lessons = Object.values(import.meta.glob<Lesson>('../../lessons/*.json', { eager: true, import: 'default' }));
const stepOf = (lesson: string, id: string) => lessons.find((l) => l.id === lesson)?.sections.flatMap((s) => s.steps).find((s) => s.id === id) as Step;

function paramsFor(step: Step): NestedRowsParams | null {
  const d = step.diagram;
  if (d.type === 'loop-run') return rowsFromLoopRun(d as LoopRunDiagram, step.code?.content);
  const cd = d as CodeRunDiagram;
  const opts = { args: argStrings(cd.args), trace: false, runawayAt: DIAGRAM_RUNAWAY, entry: cd.entry, stdin: cd.stdin ?? '', lang: langOfTag(step.code?.language) };
  const notes = run(step.code?.content ?? '', opts);
  const runAs = cd.runAs && usesRunAs(cd, notes) ? run(cd.runAs, opts) : null;
  const table = buildCodeRun(cd, notes, runAs, null, step.code?.content ?? null).frames.at(-1)?.table;
  return table ? rowsFromTable(table, step.code?.content) : null;
}

const GOLDEN: [string, number, number, number][] = [
  ['n1', 4, 12, 16],
  ['n4', 4, 10, 14],
  ['n8', 5, 31, 36],
  ['hw1', 9, 36, 45],
  ['hw2', 8, 36, 44],
  ['hw3', 4, 30, 34],
  ['hw4', 5, 55, 60],
];

describe('nested-rows golden (Class 4)', () => {
  it.each(GOLDEN)('%s: %i / %i / %i', (id, outer, inner, total) => {
    const step = stepOf('class-04', id);
    expect(usesNestedRows(step.diagram)).toBe(true);
    const p = paramsFor(step);
    expect(p).not.toBeNull();
    const r = runScene(nestedRowsScene(p as NestedRowsParams));
    const last = r.states.at(-1)!;
    expect([last.outer, last.inner, last.total]).toEqual([outer, inner, total]);
    expect(r.says.at(-1)).toBe(`The outer check is false, so the loops stop. Outer loop: **${outer}**, inner loop: **${inner}**, total: **${total}** iterations.`);
    for (const say of r.says) expect(say).not.toMatch(/\{[a-z]/i);
  });

  it('more than 10 rows: the first 8, a ⋮ row and the last; the counts stay whole', () => {
    expect(shownRows(14)).toEqual({ rows: [0, 1, 2, 3, 4, 5, 6, 7, 13], gapAfter: 7 });
    const rows = Array.from({ length: 14 }, (_, k) => ({ outer: String(k + 1), inner: ['1', '2'] }));
    const r = runScene(nestedRowsScene({ outerVar: 'i', innerVar: 'j', rows }));
    expect(r.states.at(-1)).toMatchObject({ outer: 14, inner: 28, total: 42 });
    expect(r.says.find((s) => s.startsWith('Rows i = 9 … 13'))).toBeDefined();
  });

  it('every two-level loop in the lessons gets rows', () => {
    for (const l of lessons)
      for (const s of l.sections.flatMap((x) => x.steps))
        if (usesNestedRows(s.diagram)) expect(paramsFor(s)?.rows.length ?? 0, `${l.id}/${s.id}`).toBeGreaterThan(0);
  });
});
