// Messages between the playground page and its Web Worker (src/playground/worker.ts). Everything
// is plain data (errors become ErrorInfo), so it can be posted between threads.

import type { Estimate, Fit, Prediction, Sample } from './complexity';
import type { PlaygroundError, PlaygroundErrorKind } from './errors';
import type { RunResult } from './interpreter';

export interface ErrorInfo {
  kind: PlaygroundErrorKind;
  message: string;
  line: number;
  col: number | null;
}

export const errorInfo = (e: PlaygroundError): ErrorInfo => ({ kind: e.kind, message: e.message, line: e.line, col: e.col });

export type RunInfo = Omit<RunResult, 'error'> & { error: ErrorInfo | null };

export type EstimateInfo =
  | { kind: 'ok'; samples: Sample[]; best: Fit; fits: Fit[]; growth: string; predictions: Prediction[]; verdict: string }
  | { kind: 'irregular'; samples: Sample[]; fits: Fit[]; verdict: string }
  | { kind: 'too-slow'; samples: Sample[]; verdict: string }
  | { kind: 'error'; samples: Sample[]; error: ErrorInfo; verdict: string };

export const estimateInfo = (e: Estimate): EstimateInfo => (e.kind === 'error' ? { ...e, error: errorInfo(e.error) } : e);

export interface JobInput {
  source: string;
  entry: string | null;
  args: Record<string, string>;
}

export type WorkerRequest = (JobInput & { kind: 'run' | 'trace' }) | (JobInput & { kind: 'estimate' });

export type WorkerResponse = { kind: 'run'; result: RunInfo } | { kind: 'estimate'; result: EstimateInfo };
