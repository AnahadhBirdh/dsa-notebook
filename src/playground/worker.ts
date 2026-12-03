// The playground's Web Worker: runs the student's code away from the page, so an infinite loop can
// never freeze it (the page terminates this worker after its time limit). One job per worker.
//   run / trace   run the code once (optionally recording every step)
//   analyze       time & space complexity (static analysis + measurement), the correctness check
//                 against the notes' code, and predicted times (docs/COMPLEXITY.md)

import { analyzeSource } from '../analysis/analyze';
import { checkCorrectness } from '../analysis/correctness';
import { cxEqual } from '../analysis/cx';
import { predictTimes } from '../analysis/predict';
import { run } from './interpreter';
import { errorInfo, type AnalysisInfo, type WorkerRequest, type WorkerResponse } from './protocol';

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (message: WorkerResponse) => void;
};

scope.onmessage = (event) => {
  const job = event.data;
  if (job.kind === 'analyze') {
    const a = analyzeSource(job.source, job.entry ?? undefined, job.args, job.problem?.inputs ?? {});
    const m = a.measurement;
    const params = m ? m.params.map((p) => ({ param: p.param, letter: p.letter, samples: p.samples, time: p.time, space: p.space })) : [];
    // the fitted constant only when the measurement agrees with the verdict
    const constant = m?.kind === 'ok' && m.time.cx && a.time.cx && cxEqual(m.time.cx, a.time.cx) ? m.time.constant : 1;
    const result: AnalysisInfo = {
      entry: a.entry,
      time: a.time,
      space: a.space,
      reasons: a.reasons,
      why: a.why,
      spaceFormula: a.spaceFormula,
      params,
      error: a.error ? errorInfo(a.error) : null,
      correctness: job.reference ? checkCorrectness(job.source, job.entry, job.reference, job.problem ?? undefined) : null,
      predictions: a.time.cx ? predictTimes(a.time.cx, constant) : [],
    };
    scope.postMessage({ kind: 'analyze', result });
    return;
  }
  const result = run(job.source, { entry: job.entry ?? undefined, args: job.args, trace: job.kind === 'trace', runawayAt: job.runawayAt });
  scope.postMessage({ kind: 'run', result: { ...result, error: result.error ? errorInfo(result.error) : null } });
};
