// The worker's `explain` job ("Explain my code", docs/EXPLAIN_MY_CODE.md): one traced run with the
// student's inputs ("Run with": the program's main when it has one), and the complexity analysis of
// the focus function for all N. The analyzer picks the inputs that grow by their role (sorted arrays
// for a binary search, a missing / present search key), so nothing is passed here.

import { analysisInfo } from './analysisInfo';
import { PlaygroundError } from './errors';
import { defaultEntry, run } from './interpreter';
import { parseSource } from '../lang';
import { errorInfo, type ExplainInput, type ExplainOutput } from './protocol';

/** An infinite loop is stopped after this many rounds (the trace keeps the first 2,000 events). */
export const EXPLAIN_RUNAWAY = 100_000;

export function explainJob(job: ExplainInput): ExplainOutput {
  let entry = job.entry;
  try {
    entry ??= defaultEntry(parseSource(job.source, job.lang ?? 'cpp'));
  } catch (e) {
    if (!(e instanceof PlaygroundError)) throw e;
  }
  const r = run(job.source, { entry: entry ?? undefined, args: job.args, trace: true, runawayAt: EXPLAIN_RUNAWAY, lang: job.lang ?? 'cpp', stdin: job.stdin ?? '' });
  const result = { ...r, error: r.error ? errorInfo(r.error) : null };
  const analysis = r.error && (r.error.kind === 'syntax' || r.error.kind === 'unsupported') ? null : analysisInfo({ source: job.source, entry, args: job.args, inputs: {}, lang: job.lang ?? 'cpp' });
  return { run: result, analysis };
}
