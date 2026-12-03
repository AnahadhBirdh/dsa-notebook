// Runs a playground job in a fresh Web Worker with a hard time limit: after the limit the worker is
// terminated, so even code that never stops cannot freeze the page.

import type { Judgement } from '../lib/practice/judge';
import type { AnalysisInfo, AnalyzeInput, ExplainInput, ExplainOutput, JobInput, JudgeInput, RunInfo, WorkerResponse } from './protocol';

export const RUN_TIMEOUT_MS = 3000;
/** The analysis runs the code many times (growing sizes + the correctness check). */
export const ANALYZE_TIMEOUT_MS = 10000;

export type JobOutcome<T> = { ok: true; value: T } | { ok: false; message: string };

function job<T>(request: object, timeoutMs: number, pick: (r: WorkerResponse) => T | null): { promise: Promise<JobOutcome<T>>; cancel: () => void } {
  let worker: Worker | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let settle: (outcome: JobOutcome<T>) => void = () => {};
  const finish = (outcome: JobOutcome<T>) => {
    clearTimeout(timer);
    worker?.terminate();
    worker = null;
    settle(outcome);
  };
  const promise = new Promise<JobOutcome<T>>((resolve) => {
    settle = resolve;
    try {
      worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    } catch {
      resolve({ ok: false, message: "This browser can't run the playground (Web Workers are blocked)." });
      return;
    }
    timer = setTimeout(
      () =>
        finish({
          ok: false,
          message: `Stopped after ${timeoutMs / 1000} seconds: your code took too long. Is there a loop that never ends?`,
        }),
      timeoutMs,
    );
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const value = pick(event.data);
      finish(value === null ? { ok: false, message: 'Something went wrong in the playground.' } : { ok: true, value });
    };
    worker.onerror = () => finish({ ok: false, message: 'Something went wrong in the playground.' });
    worker.postMessage(request);
  });
  return { promise, cancel: () => finish({ ok: false, message: 'Stopped.' }) };
}

export function runJob(input: JobInput, trace: boolean) {
  return job<RunInfo>({ ...input, kind: trace ? 'trace' : 'run' }, RUN_TIMEOUT_MS, (r) => (r.kind === 'run' ? r.result : null));
}

/** The practice judge runs every test, then the complexity analysis. */
export const JUDGE_TIMEOUT_MS = 20000;

export function judgeJob(input: JudgeInput) {
  return job<Judgement>({ ...input, kind: 'judge' }, JUDGE_TIMEOUT_MS, (r) => (r.kind === 'judge' ? r.result : null));
}

export function analyzeJob(input: AnalyzeInput) {
  return job<AnalysisInfo>({ ...input, kind: 'analyze' }, ANALYZE_TIMEOUT_MS, (r) => (r.kind === 'analyze' ? r.result : null));
}

/** "Explain my code": one traced run + the analysis (which runs the code many times). */
export const EXPLAIN_TIMEOUT_MS = 15000;

export function explainJob(input: ExplainInput) {
  return job<ExplainOutput>({ ...input, kind: 'explain' }, EXPLAIN_TIMEOUT_MS, (r) => (r.kind === 'explain' ? r.result : null));
}
