import { langOfTag } from '../lang';
import { run } from '../playground/interpreter';
import type { CodeRunDiagram, Step } from '../types/lesson';
import { argStrings, usesRunAs } from './codeRun';
import { bruteScan, pairsScan } from './factors';
import { simulateLoops } from './loops';
import { evaluate } from './mathExpr';

export const LESSON_FRAME_BUDGET = 500;
export interface ExperimentResult {
  count: number | null;
  unit: 'iterations' | 'bytes' | 'terms';
  result?: string;
  message?: string;
}

export function notesN(step: Step): number | undefined {
  if (!step.nRange || !step.nRole || step.nRole === 'none') return;
  const d = step.diagram;
  switch (d.type) {
    case 'loop-run': {
      if (step.code && !/\bN\b/.test(step.code.content)) return undefined;
      const [min, max] = step.nRange;
      return step.nRole === 'unused' && (d.n < min || d.n > max) ? Math.min(max, Math.max(min, 10)) : d.n;
    }
    case 'factor-scan': case 'factor-pairs': case 'space-tally': return d.n;
    case 'pair-sum': return typeof d.n === 'number' ? d.n : 10;
    case 'code-run': {
      const n = step.nRole === 'stdin' ? Number(d.stdin?.trim().split(/\s+/)[0]) : (d.args ?? d.scenarios?.[0]?.args)?.N;
      return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
    }
    case 'trace-table': return step.id === 'std-examples' ? 198 : 6432;
    case 'derivation': return step.id === 'tle-count' ? 10 : undefined;
  }
}

function resizedArgs(step: Step, args: CodeRunDiagram['args'], n: number, random: () => number) {
  const updated: NonNullable<CodeRunDiagram["args"]> = { ...args, N: n };
  for (const [key, value] of Object.entries(args ?? {})) {
    if (!Array.isArray(value) || value.some(Array.isArray) || value.length === n) continue;
    const [low, high] = step.problem?.constraints?.[key] ?? [Math.min(...value as number[]), Math.max(...value as number[])];
    const array = Array.from({ length: n }, () => low + Math.floor(random() * (high - low + 1)));
    updated[key] = array;
    if (typeof args?.k === 'number') {
      const at = (value as number[]).indexOf(args.k) === 0 ? 0 : n - 1;
      for (let i = 0; i < n; i++) if (array[i] === args.k) array[i] = args.k === high ? low : high;
      array[at] = args.k;
    }
  }
  return updated;
}

export function withLessonInput(step: Step, n: number, m?: number, random = Math.random): Step {
  const d = step.diagram;
  switch (d.type) {
    case 'loop-run':
      return { ...step, exampleN: n, diagram: { ...d, n: step.nRole === 'unused' ? d.n : n, m: m ?? d.m } };
    case 'factor-scan': case 'factor-pairs': case 'space-tally': case 'pair-sum':
      return { ...step, exampleN: n, diagram: { ...d, n } };
    case 'code-run': {
      if (step.nRole === 'stdin') {
        const [, ...rest] = d.stdin?.trim().split(/\s+/) ?? [];
        return { ...step, exampleN: n, diagram: { ...d, stdin: [n, ...rest].join(' ') } };
      }
      const update = (args: CodeRunDiagram['args']) => resizedArgs(step, args, n, random);
      return { ...step, exampleN: n, diagram: {
        ...d,
        args: d.args ? update(d.args) : undefined,
        scenarios: d.scenarios?.map((s) => ({ ...s, args: update(s.args),
          label: /^N\s*=/.test(s.label) ? `N = ${n}` : s.label, say: undefined,
        })),
        expectReturn: undefined,
      } };
    }
    case 'derivation':
      if (step.id === 'tle-count') return { ...step, exampleN: n, diagram: { type: 'factor-scan', n, mode: 'brute' } };
  }
  return step;
}

export function experimentResult(step: Step): ExperimentResult {
  const d = step.diagram;
  const iterations = 'iterations' as const;
  switch (d.type) {
    case 'loop-run': {
      const r = simulateLoops(d, { countOnly: true });
      return {
        count: r.infinite || r.tooLong ? null : [...r.counts, ...r.innerTotals].reduce((sum, n) => sum + n, 0),
        unit: iterations,
        message: r.infinite ? 'Infinite loop' : r.tooLong ? 'Run limit reached' : undefined,
      };
    }
    case 'factor-scan': case 'factor-pairs': {
      const r = d.type === 'factor-pairs' || d.mode === 'pairs' ? pairsScan(d.n) : bruteScan(d.n);
      return { count: r.iterations, unit: iterations, result: `${r.c} factors` };
    }
    case 'pair-sum':
      return { count: typeof d.n === 'number' ? d.n : null, unit: 'terms',
        result: typeof d.n === 'number' ? String(d.n * (d.n + 1) / 2) : undefined };
    case 'space-tally':
      return { unit: 'bytes', count: d.items.filter((item) => item.kind === 'aux').reduce((sum, item) => sum + evaluate(item.bytes, d.n), 0) };
    case 'code-run': {
      const source = step.code?.content;
      if (!source) break;
      const options = { entry: d.entry, args: argStrings(d.args ?? d.scenarios?.[0]?.args),
        stdin: d.stdin, lang: langOfTag(step.code?.language), maxWork: 12000, runawayAt: 12000 };
      const original = run(source, options);
      const r = d.runAs && usesRunAs(d, original) ? run(d.runAs, options) : original;
      if (r.error) return { count: null, unit: iterations, message: d.infinite || r.error.kind === "runaway" ? 'Infinite loop' : r.error.message };
      const result = r.returnValue ?? (r.output.trim() || undefined);
      return { count: r.loops.reduce((sum, loop) => sum + loop.total, 0), unit: iterations,
        result: result && /^cd-/.test(step.id) ? `${result} digits` : result };
    }
  }
  return { count: null, unit: iterations };
}
