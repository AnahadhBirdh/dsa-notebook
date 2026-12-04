// Messages between the playground page and its Web Worker (src/playground/worker.ts). Everything
// is plain data (errors become ErrorInfo), so it can be posted between threads.

import type { Judgement } from '../lib/practice/judge';
import type { CodeSpec } from '../types/practice';
import type { Part } from '../analysis/analyze';
import type { Correctness } from '../analysis/correctness';
import type { Fit, Sample } from '../analysis/measure';
import type { Prediction } from '../analysis/predict';
import type { Problem } from '../types/lesson';
import type { LangId } from '../lang';
import type { Estimate } from '../analysis/estimate';
import type { PlaygroundError, PlaygroundErrorKind } from './errors';
import type { RunResult } from './interpreter';

export interface ErrorInfo {
  kind: PlaygroundErrorKind;
  message: string;
  line: number;
  col: number | null;
  /** The real compiler's words for the same mistake, when we know them. */
  compiler?: string | null;
}

export const errorInfo = (e: PlaygroundError): ErrorInfo => ({ kind: e.kind, message: e.message, line: e.line, col: e.col, compiler: e.compiler });

export type RunInfo = Omit<RunResult, 'error'> & { error: ErrorInfo | null };

/** The complexity analysis, ready to show (docs/COMPLEXITY.md). */
export interface AnalysisInfo {
  entry: string | null;
  /** The function the verdict is about (null: only main with fixed data), its sizes in words, main's note. */
  focus: string | null;
  sizeText: string[];
  mainNote: string | null;
  /** Things to check the analysis is sure about, and the largest N the answer holds for. */
  warnings: string[];
  validUpTo: number | null;
  validUpToWhy: string | null;
  /** Code the playground can't run yet: the message and an estimate from reading it. */
  unsupported: string | null;
  estimate: Estimate | null;
  /** Other algorithm functions main calls: one card each. */
  others: { name: string; time: string; space: string; sizeText: string[] }[];
  time: Part;
  space: Part;
  reasons: string[];
  why: string | null;
  spaceFormula: string | null;
  /** Like the notes: input / output (red) and auxiliary (blue) variables, auxiliary and total bytes. */
  space2: { items: { name: string; bytes: string; kind: 'input' | 'output' | 'aux' }[]; auxText: string; totalText: string | null; totalBigO: string | null } | null;
  /** The course's TLE rule for the student's N: "N = 10⁵ → 10¹⁰ iterations ≈ 1.7 min → TLE". */
  tleLine: string | null;
  /** One measurement series per size parameter (N, M). */
  params: { param: string; letter: string; samples: Sample[]; time: Fit; space: Fit }[];
  error: ErrorInfo | null;
  /** Same answers as the reference? (null: no reference for this code) */
  correctness: Correctness | null;
  predictions: Prediction[];
}

export interface JobInput {
  source: string;
  entry: string | null;
  args: Record<string, string>;
  /** Loop iterations before an "infinite loop" stop (lesson diagrams use fewer than the playground). */
  runawayAt?: number;
  /** The language of the source (default C++), and the Input (stdin) box. */
  lang?: LangId;
  stdin?: string;
}

export interface AnalyzeInput extends JobInput {
  /** The language of `reference` (the notes' code is C++ unless the lesson says otherwise). */
  referenceLang?: LangId;
  /** The code to compare answers with (the notes' code or problem.reference), if any. */
  reference: string | null;
  problem: Problem | null;
}

/** Practice: judge a student's code against a code question (docs/PRACTICE.md). */
export interface JudgeInput {
  source: string;
  spec: CodeSpec;
}

/** "Explain my code" (docs/EXPLAIN_MY_CODE.md): a traced run + the analysis. */
export interface ExplainInput {
  source: string;
  entry: string | null;
  args: Record<string, string>;
  lang?: LangId;
  stdin?: string;
}

export interface ExplainOutput {
  run: RunInfo;
  /** null when the code can't be analysed (syntax error, not supported yet). */
  analysis: AnalysisInfo | null;
}

export type WorkerRequest = (JobInput & { kind: 'run' | 'trace' }) | (AnalyzeInput & { kind: 'analyze' }) | (JudgeInput & { kind: 'judge' }) | (ExplainInput & { kind: 'explain' });

export type WorkerResponse =
  | { kind: 'run'; result: RunInfo }
  | { kind: 'analyze'; result: AnalysisInfo }
  | { kind: 'judge'; result: Judgement }
  | { kind: 'explain'; result: ExplainOutput };
