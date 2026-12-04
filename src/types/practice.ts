import type { LangId } from '../lang';
// The Practice question bank (docs/PRACTICE.md, "File format"): src/practice/class-NN.json.
// Everything in Practice is written for this app, NOT from the class notes (always labelled).

export type QuestionKind = 'mcq' | 'numeric' | 'formula' | 'output' | 'code' | 'think';
export type Level = 'easy' | 'medium' | 'hard' | 'thinking';

/** A lesson step a question is based on. */
export interface TopicRef {
  lesson: string;
  step: string;
}

/** A value given to a parameter, or an expected result. */
export type PracticeValue = number | string | boolean | number[] | number[][];

export interface CodeSpec {
  /** The language of starter and reference (default C++; tests/practice-c.json gives C versions). */
  lang?: LangId;
  entry: string;
  params: { name: string; type: string }[];
  returns: string;
  starter: string;
  reference: string;
  tests: { args: Record<string, PracticeValue>; expect: PracticeValue }[];
  constraints: Record<string, [number, number]>;
  target: { time: string; space: string };
  /** Generators for arrays / keys (COMPLEXITY.md, plus "max": every value at its maximum). */
  inputs?: Record<string, string[]>;
  /** The interpreter version needed (default "v1"). */
  requires?: string;
  randomTests?: number;
}

interface QuestionBase {
  id: string;
  title: string;
  level: Level;
  prompt: string;
  topics: TopicRef[];
  skills: string[];
  hints: string[];
  solution: string[];
  reviewFlag?: string;
}

export type Question =
  | (QuestionBase & { kind: 'mcq'; options: string[]; correct: number })
  | (QuestionBase & { kind: 'numeric'; answer: number; unit?: string })
  | (QuestionBase & { kind: 'formula'; answer: string; variables?: string[] })
  | (QuestionBase & { kind: 'output'; code: string; answer: string; args?: Record<string, PracticeValue> })
  | (QuestionBase & { kind: 'code'; code: CodeSpec })
  | (QuestionBase & { kind: 'think' });

export interface PracticeFile {
  schemaVersion: 1;
  lesson: string;
  label: string;
  note: string;
  questions: Question[];
}
