// Class 5 (Big O): the computed diagrams give the notes' numbers, and the code steps run as the
// notes say (docs/LESSON_FORMAT.md tests; Part 11 check-yourself list).
import { describe, expect, it } from 'vitest';
import lesson from '../lessons/class-05.json';
import { analyzeSource } from '../analysis/analyze';
import { formatCx } from '../analysis/cx';
import { run } from '../playground/interpreter';
import type { CodeRunDiagram, GrowthChartDiagram, Lesson, OrderLadderDiagram, Step, TermShareDiagram } from '../types/lesson';
import { argStrings, buildCodeRun, DIAGRAM_RUNAWAY } from './codeRun';
import { crossText, crossings, growthFrames, ladderRows, outOfOrder, shareText, shares, variantFunctions } from './growth';
import { validateLessonData } from './lessonSchema';

const parsed = validateLessonData('class-05', lesson);
if (!parsed.ok) throw new Error(parsed.errors.join('\n'));
const L: Lesson = parsed.lesson;
const steps = L.sections.flatMap((s) => s.steps);
const step = (id: string) => steps.find((s) => s.id === id) as Step;

function firstCross(d: GrowthChartDiagram, variant = 0): string {
  const [a, b] = variantFunctions(d, variant);
  const x = crossings(a?.expr ?? '', b?.expr ?? '', d.xMin ?? 1, d.xMax, d.scale ?? 'linear');
  return crossText(x[0] as number);
}

describe('Class 5 lesson', () => {
  it('is valid, with no placeholder diagrams', () => {
    expect(L.classNumber).toBe(5);
    expect(steps.every((s) => s.diagram.type !== 'unsupported')).toBe(true);
  });
  it('graph: two tabs; the log10 tab crosses at 3,550 (the notes), the log2 tab at 13,747', () => {
    const d = step('graph').diagram as GrowthChartDiagram;
    expect(d.variants).toHaveLength(2);
    expect(firstCross(d, 0)).toBe('3,550');
    expect(firstCross(d, 1)).toBe('13,747');
    expect(step('graph').notes.join(' ')).toContain('3550');
  });
  it('issue1-con crosses at exactly 100,000; issue2 at 1.29', () => {
    expect(firstCross(step('issue1-con').diagram as GrowthChartDiagram)).toBe('100,000');
    expect(firstCross(step('issue2').diagram as GrowthChartDiagram)).toBe('1.29');
  });
  it('every growth-chart builds silent-free frames', () => {
    for (const s of steps.filter((x) => x.diagram.type === 'growth-chart')) {
      const d = s.diagram as GrowthChartDiagram;
      for (let v = 0; v < (d.variants?.length ?? 1); v++) growthFrames(d, v).forEach((f) => expect(f.say.trim()).not.toBe(''));
    }
  });
  it('order-ladder at N = 64: 6, 8, 64, 384, 512, 4,096, 262,144, then 2^64, 64!, 64^64 exactly; N = 9 is out of order', () => {
    const d = step('order-ladder').diagram as OrderLadderDiagram;
    const rows = ladderRows(d);
    expect(rows.slice(0, 7).map((r) => r.text)).toEqual(['6', '8', '64', '384', '512', '4,096', '262,144']);
    expect(rows[7]?.exact).toBe(2n ** 64n);
    expect(rows[8]?.text).toMatch(/\(90 digits\)$/);
    expect(rows[9]?.text).toMatch(/\(116 digits\)$/);
    expect(outOfOrder(rows)).toEqual([]);
    expect(outOfOrder(ladderRows(d, 9)).length).toBeGreaterThan(0);
  });
  it('term-share: N² + 10N gives 50%, 9.09%, 0.0999%', () => {
    const d = step('why-ho-try').diagram as TermShareDiagram;
    expect([10, 100, 10000].map((n) => shareText(shares(d, n)[1]?.share ?? 0))).toEqual(['50%', '9.09%', '0.0999%']);
  });
  it('search: Best case 1 iteration, Worst case 5', () => {
    const s = step('search');
    const d = s.diagram as CodeRunDiagram;
    expect(d.scenarios?.map((x) => x.label)).toEqual(['Best case', 'Worst case']);
    const loops = (d.scenarios ?? []).map((sc) => {
      const r = run(s.code?.content ?? '', { args: argStrings(sc.args), trace: true, runawayAt: DIAGRAM_RUNAWAY });
      const p = buildCodeRun(d, r, null, sc);
      expect(p.frames.at(-1)?.say).toContain(sc.say ?? '');
      return { total: r.loops[0]?.total, value: r.returnValue, last: p.frames.at(-1)?.say ?? '' };
    });
    expect(loops.map((x) => x.total)).toEqual([1, 5]);
    expect(loops.map((x) => x.value)).toEqual(['true', 'false']);
    expect(loops[0]?.last).toContain('The loop ran **1** time.');
    expect(loops[1]?.last).toContain('The loop ran **5** times.');
  });
  it('max4: returns 8; the loop stops after i = 3 (4 times); the answer waits for the guess', () => {
    const s = step('max4');
    const r = run(s.code?.content ?? '', { args: argStrings((s.diagram as CodeRunDiagram).args) });
    expect(r.returnValue).toBe('8');
    expect(r.loops[0]?.total).toBe(4);
    expect(s.interaction?.type).toBe('predict');
    expect(s.answer?.length).toBeGreaterThan(0);
  });
  it('playground: max4 with i<4 is O(1); changed to i<N it is O(N)', () => {
    const code = step('max4').code?.content ?? '';
    const inputs = { arr: ['random'] };
    expect(formatCx(analyzeSource(code, undefined, {}, inputs).time.cx ?? [])).toBe('O(1)');
    expect(formatCx(analyzeSource(code.replace('i<4', 'i<N'), undefined, {}, inputs).time.cx ?? [])).toBe('O(N)');
  });
  it('Review mode: 3 flags, on steps 1, 3 and 6', () => {
    const flagged = steps.flatMap((s, k) => (s.reviewFlag ? [k + 1] : []));
    expect(flagged).toEqual([1, 3, 6]);
  });
});
