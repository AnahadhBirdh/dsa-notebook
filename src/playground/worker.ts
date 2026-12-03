// The playground's Web Worker: runs the student's code away from the page, so an infinite loop can
// never freeze it (the page terminates this worker after its time limit). One job per worker.
//   run / trace   run the code once (optionally recording every step)
//   analyze       time & space complexity (static analysis + measurement), the correctness check
//                 against the notes' code, and predicted times (docs/COMPLEXITY.md)
//   judge         a practice code question (docs/PRACTICE.md)
//   explain       "Explain my code": a traced run + the analysis (docs/EXPLAIN_MY_CODE.md)

import { judge } from '../lib/practice/judge';
import { analysisInfo } from './analysisInfo';
import { run } from './interpreter';
import { errorInfo, type RunInfo, type WorkerRequest, type WorkerResponse } from './protocol';
import { explainJob } from './explainJob';

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (message: WorkerResponse) => void;
};

scope.onmessage = (event) => {
  const job = event.data;
  if (job.kind === 'judge') {
    scope.postMessage({ kind: 'judge', result: judge(job.source, job.spec) });
    return;
  }
  if (job.kind === 'analyze') {
    scope.postMessage({ kind: 'analyze', result: analysisInfo(job) });
    return;
  }
  if (job.kind === 'explain') {
    scope.postMessage({ kind: 'explain', result: explainJob(job) });
    return;
  }
  const result = run(job.source, { entry: job.entry ?? undefined, args: job.args, trace: job.kind === 'trace', runawayAt: job.runawayAt, lang: job.lang ?? 'cpp', stdin: job.stdin ?? '' });
  const info: RunInfo = { ...result, error: result.error ? errorInfo(result.error) : null };
  scope.postMessage({ kind: 'run', result: info });
};
