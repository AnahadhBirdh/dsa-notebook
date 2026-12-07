// The batch's problem sheet (src/data/practice-registry.json, schema version 2, docs/PRACTICE.md
// "Problem sheet"): every class of both semesters with its classwork / homework problem names.
// Names and (version 3) links to the judge sites. Shown exactly as in the file; never from the class notes.

export type BatchId = 'prev' | 'curr';

export interface RegistryProblem {
  name: string;
  type: 'classwork' | 'homework';
  difficulty: 'easy' | 'medium' | 'hard';
  /** The judge site, or '' when the sheet doesn't say. */
  platform: '' | 'leetcode' | 'gfg' | 'interviewbit' | 'hackerrank';
  /** The problem's page on the judge site, from the sheet's hyperlink (schema version 3). */
  url?: string;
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
  /** How many problems have a url (schema version 3). */
  problemsWithUrl?: number;
  classes: PracticeClass[];
}
