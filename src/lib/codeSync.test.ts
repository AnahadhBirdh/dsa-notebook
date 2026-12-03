// The Sync rule (docs/LESSON_FORMAT.md, "Sync rule for every diagram with codeSync"): for EVERY frame
// of EVERY diagram with codeSync, in all lessons:
//   1. the highlighted line is the line for that frame's event, and that code line really is that
//      event (the check line holds the condition, the update line the update, …);
//   2. the Variables panel shows the values at that moment;
//   3. the numbers in the narration are numbers the Variables panel (or the code line, or the
//      diagram's own counter) shows.
// A frame that combines two events (e.g. a check and an update) fails 1 or 2.

import { describe, expect, it } from 'vitest';
import type { FactorScanDiagram, Lesson, Loop, LoopRunDiagram, Step } from '../types/lesson';
import { isLineActive, type CodeLine } from './codeHighlight';
import { scanCodeLine, type ScanStep } from './factors';
import { loopCodeLine, loopOfFrame, syncLines, type LoopFrame } from './loops';
import { factorScanFrames, loopRun } from './narration';
import { loopVariables, scanVariables, type VariableRow } from './variables';

const lessons = Object.values(import.meta.glob<Lesson>('../lessons/*.json', { eager: true, import: 'default' })).sort(
  (a, b) => a.classNumber - b.classNumber,
);
const synced = lessons.flatMap((lesson) =>
  lesson.sections
    .flatMap((s) => s.steps)
    .map((step, k) => ({ lesson, step, number: k + 1 }))
    .filter(({ step }) => step.code !== undefined && 'codeSync' in step.diagram && step.diagram.codeSync !== undefined),
);

/** The code with spaces removed, per 1-based line. */
const codeLines = (step: Step) => (step.code?.content ?? '').split('\n').map((l) => l.replace(/\s+/g, ''));
const linesOf = (line: CodeLine): number[] =>
  line === null ? [] : typeof line === 'number' ? [line] : Array.from({ length: line.to - line.from + 1 }, (_, k) => line.from + k);
const numbersIn = (text: string) => (text.match(/\d+/g) ?? []).map(Number);
const panelNumbers = (rows: VariableRow[]) => rows.flatMap((r) => [...numbersIn(r.value ?? ''), ...numbersIn(r.old ?? '')]);
const row = (rows: VariableRow[], name: string) => rows.find((r) => r.name === name);

describe('Sync rule: every codeSync diagram in the lessons', () => {
  it('finds them (factor-scan in Class 1, loop-run in Class 3)', () => {
    expect(synced.map(({ step }) => step.diagram.type)).toContain('factor-scan');
    expect(synced.map(({ step }) => step.diagram.type)).toContain('loop-run');
  });

  // ---------- loop-run ----------
  const loopSteps = synced.filter(({ step }) => step.diagram.type === 'loop-run');
  it.each(loopSteps.map(({ lesson, step, number }) => [`Class ${lesson.classNumber} step ${number}`, step] as const))('%s (loop-run)', (_name, step) => {
    const d = step.diagram as LoopRunDiagram;
    const { result, say } = loopRun(d, true);
    const code = codeLines(step);
    result.frames.forEach((f, k) => {
      const where = `frame ${k + 1} (${f.level} ${f.kind} ${f.var})`;
      const prev = k > 0 ? (result.frames[k - 1] as LoopFrame) : null;
      const loop = loopOfFrame(d, f);
      const own = syncLines(d, loop.var);
      const outer = d.loops[f.loop] as Loop;
      const line = loopCodeLine(d, f);
      const text = (n: number) => code[n - 1] ?? '';

      // 1. the line, and that the code on it is this event
      if (own) {
        if (f.kind !== 'summary') expect(line, `${where}: a line is highlighted`).not.toBeNull();
        const at = typeof line === 'number' ? text(line) : '';
        const cond = `${loop.var}${loop.cond}`;
        switch (f.kind) {
          case 'init':
            if (loop.declaredOutside || loop.kind === 'while') {
              expect(at, `${where}: the declaration line`).toContain(`${loop.var}=`);
            } else {
              expect(line, where).toBe(own.check);
              expect(at, `${where}: the for line declares ${loop.var}`).toContain(`${loop.var}=`);
            }
            break;
          case 'check-true':
          case 'check-false':
          case 'gap':
            expect(line, where).toBe(own.check);
            expect(at, `${where}: the check line holds the condition`).toContain(cond);
            break;
          case 'body':
            expect(line, where).toBe(own.body);
            if (loop.label) expect(at, `${where}: the body line`).toContain(loop.label.replace(/\s+/g, ''));
            break;
          case 'update':
          case 'infinite': {
            expect(line, where).toBe(own.update ?? own.check);
            const forms = { '++': [`${loop.var}++`], '--': [`${loop.var}--`], '*2': [`${loop.var}=${loop.var}*2`, `${loop.var}*=2`], '/2': [`${loop.var}=${loop.var}/2`, `${loop.var}/=2`] }[loop.update];
            expect(forms.some((form) => at.includes(form)), `${where}: the update line "${at}" holds ${forms[0]}`).toBe(true);
            break;
          }
          case 'inner':
            expect(linesOf(line)).toContain(own.check);
            break;
          case 'summary':
            expect(line).toBe(typeof d.codeSync?.end === 'number' ? d.codeSync.end : null);
            break;
        }
      }

      // 2. the Variables at that moment
      const rows = loopVariables(d, f, prev);
      const varRow = row(rows, loop.var);
      if (f.kind === 'check-true' || f.kind === 'check-false') {
        expect(varRow?.value, where).toBe(String(f.value));
        // A check only tests: no variable changes on the same frame (that would be two events).
        expect(rows.filter((r) => r.changed).map((r) => r.name), `${where}: a check changes nothing`).toEqual([]);
        const tested = rows.find((r) => r.tested);
        expect(tested?.value, `${where}: tested now`).toBe(`${f.value} ${loop.cond} ${f.boundValue}`);
        expect(say[k], `${where}: narration tests the same values`).toContain(`${f.value} ${loop.cond} ${f.boundValue}`);
      }
      if (f.kind === 'update' || f.kind === 'infinite') {
        expect(varRow?.value, `${where}: the NEW value`).toBe(String(f.value));
        if (f.old !== f.value) expect(varRow?.old, `${where}: old value struck through`).toBe(String(f.old));
      }
      if (f.kind === 'body') expect(varRow?.value, where).toBe(String(f.value));
      if (f.kind === 'init') expect(varRow?.value, where).toBe(String(f.value));

      // 3. narration numbers come from the panel, the code line(s), or the iteration counters
      const allowed = new Set([
        ...panelNumbers(rows),
        ...linesOf(line).flatMap((n) => numbersIn(text(n))),
        ...numbersIn(loop.label ?? ''),
        ...numbersIn(outer.label ?? ''),
        f.k, f.skipped, ...f.innerValues, ...Object.values(f.counts), f.previousLoopCount ?? 0,
        ...result.counts, ...result.innerTotals, ...result.counts.map((c, i) => c + (result.innerTotals[i] ?? 0)),
      ]);
      for (const x of numbersIn(say[k] ?? '')) expect(allowed.has(x), `${where}: "${say[k]}": ${x} is not on screen`).toBe(true);
    });
  });

  // ---------- factor-scan ----------
  const scanSteps = synced.filter(({ step }) => step.diagram.type === 'factor-scan');
  it.each(scanSteps.map(({ lesson, step, number }) => [`Class ${lesson.classNumber} step ${number}`, step] as const))('%s (factor-scan)', (_name, step) => {
    const d = step.diagram as FactorScanDiagram;
    const { frames } = factorScanFrames(d.n, d.mode, true);
    const code = codeLines(step);
    const lineText: Record<string, string[]> = {
      init: ['c=0'],
      start: ['for(inti=1'],
      loop: [d.mode === 'pairs' ? 'i*i<=N' : 'i<=N'],
      update: ['i++'],
      stop: [d.mode === 'pairs' ? 'i*i<=N' : 'i<=N'],
      check: ['N%i==0'],
      count: ['c++'],
      countOne: ['c=c+1'],
      countTwo: ['c=c+2'],
      return: ['returnc'],
    };
    frames.forEach(({ step: s, say }, k) => {
      const where = `frame ${k + 1} (${s.phase}, i = ${s.i})`;
      const prev: ScanStep | null = k > 0 ? (frames[k - 1]?.step ?? null) : null;

      // 1. the line holds this event's code
      const line = scanCodeLine(s, d.codeSync);
      expect(line, `${where}: a line is highlighted`).not.toBeNull();
      const at = code[(line ?? 0) - 1] ?? '';
      for (const piece of lineText[s.phase] ?? []) expect(at, `${where}: line ${line} "${at}"`).toContain(piece);
      expect(isLineActive(line, line ?? -1)).toBe(true);

      // 2. the Variables at that moment
      const rows = scanVariables(d.n, d.mode, s, prev);
      expect(row(rows, 'c')?.value, where).toBe(String(s.c));
      if (s.phase === 'start' || s.phase === 'loop' || s.phase === 'update' || s.phase === 'stop') expect(row(rows, 'i')?.value, where).toBe(String(s.i));
      if (s.phase === 'update') expect(row(rows, 'i')?.old, `${where}: old i struck through`).toBe(String((s.i ?? 0) - 1));
      if (s.phase === 'loop' || s.phase === 'stop') {
        // A loop test only tests: i must not change on the same frame (that is the update's frame).
        expect(row(rows, 'i')?.changed, `${where}: the test does not also move i`).toBe(false);
        const i = s.i ?? 0;
        const tested = rows.find((r) => r.tested);
        expect(tested?.value, `${where}: tested now`).toBe(d.mode === 'pairs' ? `${i * i} <= ${d.n}` : `${i} <= ${d.n}`);
      }
      if (s.phase === 'check') expect(rows.find((r) => r.tested)?.name).toBe('N % i');

      // 3. narration numbers come from the panel, the code line, or the iteration counter
      const i = s.i ?? 0;
      const allowed = new Set([
        ...panelNumbers(rows),
        ...numbersIn(at),
        s.iterations,
        ...(d.mode === 'brute' && s.phase === 'check' ? [Math.floor(d.n / i)] : []), // "10 ÷ 3 = 3 with remainder 1"
      ]);
      for (const x of numbersIn(say)) expect(allowed.has(x), `${where}: "${say}": ${x} is not on screen`).toBe(true);
    });
  });
});
