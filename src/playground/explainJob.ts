// The worker's `explain` job ("Explain my code", docs/EXPLAIN_MY_CODE.md): one traced run with the
// student's inputs, and the complexity analysis for all N (arrays and a search key are data, not
// sizes). The page builds the code map, patterns, pictures and frames from these.

import { dataInputs } from '../lib/explain/inputs';
import { analysisInfo } from './analysisInfo';
import { PlaygroundError } from './errors';
import { defaultEntry, run } from './interpreter';
import { parseProgram } from './parser';
import { errorInfo, type ExplainInput, type ExplainOutput } from './protocol';

/** An infinite loop is stopped after this many rounds (the trace keeps the first 2,000 events). */
export const EXPLAIN_RUNAWAY = 100_000;

export function explainJob(job: ExplainInput): ExplainOutput {
  let inputs: Record<string, string[]> = {};
  let entry = job.entry;
  try {
    const program = parseProgram(job.source);
    entry ??= defaultEntry(program);
    if (entry) inputs = dataInputs(program, entry);
  } catch (e) {
    if (!(e instanceof PlaygroundError)) throw e;
  }
  const r = run(job.source, { entry: entry ?? undefined, args: job.args, trace: true, runawayAt: EXPLAIN_RUNAWAY });
  const result = { ...r, error: r.error ? errorInfo(r.error) : null };
  const analysis = r.error && (r.error.kind === 'syntax' || r.error.kind === 'unsupported') ? null : analysisInfo({ source: job.source, entry, args: job.args, inputs });
  return { run: result, analysis };
}
