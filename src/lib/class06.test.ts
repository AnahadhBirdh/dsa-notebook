// Class 6 (TLE, constraints, space): the check-yourself list of PROMPTS-PART12.md, as tests.
import { describe, expect, it } from 'vitest';
import lesson from '../lessons/class-06.json';
import { analyzeSource } from '../analysis/analyze';
import { formatCx } from '../analysis/cx';
import { bytesText } from '../analysis/static';
import { run } from '../playground/interpreter';
import type { CodeRunDiagram, Lesson, SpaceTallyDiagram, Step, TleCheckDiagram } from '../types/lesson';
import { argStrings, buildCodeRun, DIAGRAM_RUNAWAY, needsRunAs } from './codeRun';
import { validateLessonData } from './lessonSchema';
import { spaceFrames, spaceSumErrors, tleRows } from './space';

const parsed = validateLessonData('class-06', lesson);
if (!parsed.ok) throw new Error(parsed.errors.join('\n'));
const L: Lesson = parsed.lesson;
const steps = L.sections.flatMap((s) => s.steps);
const at = (n: number) => steps[n - 1] as Step;

function codeRun(step: Step, trace: boolean) {
  const d = step.diagram as CodeRunDiagram;
  const opts = { args: argStrings(d.args), trace, runawayAt: DIAGRAM_RUNAWAY };
  const notes = run(step.code?.content ?? '', opts);
  const runAs = d.runAs && needsRunAs(d, notes) ? run(d.runAs, opts) : null;
  return { notes, runAs, plan: buildCodeRun(d, notes, runAs) };
}

describe('Class 6 lesson', () => {
  it('is valid, with no placeholder diagrams', () => {
    expect(L.classNumber).toBe(6);
    expect(steps.every((s) => s.diagram.type !== 'unsupported')).toBe(true);
  });
  it('step 2 (Sum4): 5 + 2 + 7 + 1 = 15, the loop stops after i = 3', () => {
    const { notes } = codeRun(at(2), true);
    expect(notes.returnValue).toBe('15');
    expect(notes.loops[0]?.total).toBe(4);
    const sums = (notes.trace ?? []).filter((e) => e.detail.kind === 'assign' && e.detail.name === 's').map((e) => (e.detail as { value: string }).value);
    expect(sums).toEqual(['5', '7', '14', '15']);
  });
  it('step 5 (countfactor): the derivation ends at 5N + 3', () => {
    const d = at(5).diagram as { lines: { text: string }[] };
    expect(d.lines.at(-1)?.text).toContain('5N + 3');
  });
  it('step 7 (rule): > 10⁸ TLE, ≈ 10⁸ might fail or pass, < 10⁸ works', () => {
    const d = at(7).diagram as { rows: { cells: string[] }[] };
    expect(d.rows.map((r) => r.cells[0])).toEqual(['> 10⁸', '≈ 10⁸', '< 10⁸']);
  });
  it('step 8 (Try it, N = 10⁵): O(N²) is TLE, the others pass', () => {
    const rows = tleRows(at(8).diagram as TleCheckDiagram);
    expect(rows.map((r) => r.verdict)).toEqual(['works', 'works', 'works', 'TLE']);
  });
  it('step 10 prints 3000000000; step 11 (int) prints -1294967296 with a warning', () => {
    expect(codeRun(at(10), false).notes.output).toBe('3000000000\n');
    const r = codeRun(at(11), false).notes;
    expect(r.output).toBe('-1294967296\n');
    expect(r.warnings.some((w) => w.includes('int overflow'))).toBe(true);
  });
  it('steps 14-17 (space): 16 B; 56 + 4N; 8N² + 4N + 16; maxarr aux 4 B, total 4N + 12', () => {
    const tallies = [14, 15, 16, 17].map((n) => at(n).diagram as SpaceTallyDiagram);
    for (const t of tallies) expect(spaceSumErrors(t)).toEqual([]);
    expect(tallies.map((t) => t.aux.text)).toEqual(['16 B', '56 + 4N B', '8N² + 4N + 16 B', '4 B']);
    expect(tallies.map((t) => t.aux.bigO)).toEqual(['O(1)', 'O(N)', 'O(N²)', 'O(1)']);
    expect(tallies[3]?.total?.text).toBe('4N + 12 B');
    // only i is blue (auxiliary) in maxarr
    expect(tallies[3]?.items.filter((x) => x.kind === 'aux').map((x) => x.decl)).toEqual(['int i=0']);
    tallies.forEach((t) => spaceFrames(t).forEach((s) => expect(s.trim()).not.toBe('')));
  });
  it('maxarr in the analyzer: auxiliary 4 B → O(1), total 4N + 12 B', () => {
    const a = analyzeSource(at(17).code?.content ?? '', undefined, {}, { ar: ['random'] });
    expect(a.space.cx && formatCx(a.space.cx)).toBe('O(1)');
    const b = a.staticResult?.spaceBreakdown;
    expect(b && bytesText(b.aux)).toBe('4 B');
    expect(b?.totalText).toBe('4N + 12 B');
    expect(b?.items.filter((x) => x.kind === 'aux').map((x) => x.name)).toEqual(['i']);
  });
  it('step 18 (trick): a guess first; with k = 2 the inner loop runs 55 times for N = 5', () => {
    const s = at(18);
    expect(s.interaction?.type).toBe('predict');
    const { plan, runAs } = codeRun(s, false);
    expect(plan.source).toBe('runAs');
    expect(runAs?.loops[1]?.total).toBe(55);
  });
  it('Review mode: 3 flags, on steps 13, 15 and 18', () => {
    expect(steps.flatMap((s, k) => (s.reviewFlag ? [k + 1] : []))).toEqual([13, 15, 18]);
  });
});
