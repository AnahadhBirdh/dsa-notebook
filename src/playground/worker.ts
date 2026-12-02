// The playground's Web Worker: runs the student's code away from the page, so an infinite loop can
// never freeze it (the page terminates this worker after 3 seconds). One job per worker.

import { estimateSource } from './complexity';
import { run } from './interpreter';
import { errorInfo, estimateInfo, type WorkerRequest, type WorkerResponse } from './protocol';

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (message: WorkerResponse) => void;
};

scope.onmessage = (event) => {
  const job = event.data;
  const options = { entry: job.entry ?? undefined, args: job.args };
  if (job.kind === 'estimate') {
    scope.postMessage({ kind: 'estimate', result: estimateInfo(estimateSource(job.source, options.entry, job.args)) });
    return;
  }
  const result = run(job.source, { ...options, trace: job.kind === 'trace' });
  scope.postMessage({ kind: 'run', result: { ...result, error: result.error ? errorInfo(result.error) : null } });
};
