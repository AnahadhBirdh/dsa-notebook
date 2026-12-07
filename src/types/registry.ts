// The batch's problem sheet (src/data/practice-registry.json, schema version 2, docs/PRACTICE.md
// "Problem sheet"): every class of both semesters with its classwork / homework problem names.
// Names only (no links). Shown exactly as in the file; never from the class notes.

export type BatchId = 'prev' | 'curr';

export interface RegistryProblem {
  name: string;
  type: 'classwork' | 'homework';
  difficulty: 'easy' | 'medium' | 'hard';
  /** The judge site, or '' when the sheet doesn't say. */
  platform: '' | 'leetcode' | 'gfg' | 'interviewbit' | 'hackerrank';
}

export interface PracticeClass {
  id: string;
  batch: BatchId;
  batchLabel: string;
  seqInBatch: number;
  rawTitle: string;
  title: string;
  problems: RegistryProblem[];
}

export interface RegistryBatch {
  id: BatchId;
  label: string;
  classCount: number;
}

export interface PracticeRegistry {
  schemaVersion: number;
  source?: string;
  extractedAt?: string;
  batches: RegistryBatch[];
  totalClasses: number;
  classesWithProblems: number;
  totalProblems: number;
  classes: PracticeClass[];
}
