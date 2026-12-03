// The complexity analysis, ready to show (docs/COMPLEXITY.md): used by the worker's `analyze` job
// (playground) and `explain` job ("Explain my code").

import { analyzeSource } from '../analysis/analyze';
import { checkCorrectness } from '../analysis/correctness';
import { cxEqual, evalCx, formatCx, vars, type Cx } from '../analysis/cx';
import { sizeLetter } from '../analysis/measure';
import { predictTimes } from '../analysis/predict';
import { formatNumber } from '../lib/mathExpr';
import { iterationsText, PER_SECOND, timeText, verdictOf } from '../lib/space';
import type { Problem } from '../types/lesson';
import { errorInfo, type AnalysisInfo } from './protocol';

export interface AnalysisJob {
  source: string;
  entry: string | null;
  args: Record<string, string>;
  /** Data inputs (arrays, a search key) and their generators; default: the problem's. */
  inputs?: Record<string, string[]>;
  reference?: string | null;
  problem?: Problem | null;
}

export function analysisInfo(job: AnalysisJob): AnalysisInfo {
  const a = analyzeSource(job.source, job.entry ?? undefined, job.args, job.inputs ?? job.problem?.inputs ?? {});
  const m = a.measurement;
  const params = m ? m.params.map((p) => ({ param: p.param, letter: p.letter, samples: p.samples, time: p.time, space: p.space })) : [];
  // the fitted constant only when the measurement agrees with the verdict
  const constant = m?.kind === 'ok' && m.time.cx && a.time.cx && cxEqual(m.time.cx, a.time.cx) ? m.time.constant : 1;
  return {
    entry: a.entry,
    time: a.time,
    space: a.space,
    reasons: a.reasons,
    why: a.why,
    spaceFormula: a.spaceFormula,
    space2: a.staticResult?.spaceBreakdown
      ? {
          items: a.staticResult.spaceBreakdown.items,
          auxText: a.staticResult.spaceBreakdown.auxText,
          totalText: a.staticResult.spaceBreakdown.totalText,
          totalBigO: a.staticResult.spaceBreakdown.totalCx ? formatCx(a.staticResult.spaceBreakdown.totalCx) : null,
        }
      : null,
    tleLine: a.time.cx ? tleLine(a.time.cx, job.args) : null,
    params,
    error: a.error ? errorInfo(a.error) : null,
    correctness: job.reference ? checkCorrectness(job.source, job.entry, job.reference, job.problem ?? undefined) : null,
    predictions: a.time.cx ? predictTimes(a.time.cx, constant) : [],
  };
}

/** "N = 10⁵ → 10¹⁰ iterations ≈ 1.7 min → TLE" for the N the student typed (Class 6, page 3). */
export function tleLine(cx: Cx, args: Record<string, string>): string | null {
  const letters = [...new Set(cx.flatMap(vars))];
  if (letters.length !== 1) return null;
  const letter = letters[0] as string;
  const param = Object.keys(args).find((k) => sizeLetter(k) === letter);
  const n = param ? Number(args[param]) : NaN;
  if (!Number.isFinite(n) || n < 1) return null;
  const iterations = evalCx(cx, { [letter]: n });
  const nText = n >= 1000 && Number.isInteger(Math.log10(n)) ? iterationsText(n) : formatNumber(n);
  return `${letter} = ${nText} → ${iterationsText(iterations)} iterations ≈ ${timeText(iterations / PER_SECOND)} → ${verdictOf(iterations)}`;
}
