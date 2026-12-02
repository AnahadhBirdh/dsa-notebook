// TypeScript types for a lesson file (schemaVersion 1).
// Source of truth: docs/LESSON_FORMAT.md. Keep this file, src/lib/lessonSchema.ts
// and the docs in sync. `?` in the docs = optional property here.

// ---------- Lesson (top level) ----------

export interface LessonSource {
  file: string;
  pages: number;
  language: string;
}

export interface Lesson {
  schemaVersion: 1;
  id: string;
  classNumber: number;
  title: string;
  source: LessonSource;
  /** Human notes about the format. The app ignores it. */
  conventions?: Record<string, string>;
  sections: Section[];
  practice?: Practice;
}

// ---------- Section & Step ----------

export interface Section {
  id: string;
  title: string;
  steps: Step[];
}

export interface StepSource {
  page: number;
  note?: string;
}

export interface CodeBlock {
  language: string;
  content: string;
  source?: string;
}

export interface Step {
  id: string;
  title: string;
  /** INTRO, CONCEPT, THINK, ... Any string is allowed. */
  tag: string;
  source: StepSource;
  /** Mentor's content. Render verbatim, one string per line. */
  notes: string[];
  /** Added content, NOT from the notes. Always render inside the labeled Extra box. */
  extra?: string[];
  /** Question for the mentor. Visible only in Review mode. */
  reviewFlag?: string;
  interaction?: Interaction;
  code?: CodeBlock;
  diagram: Diagram;
}

// ---------- Interaction ----------

export interface PollInteraction {
  type: 'poll';
  options: string[];
  /** Step id where the answer is revealed. */
  revealAnswerAtStep: string;
}

export interface PollRevealInteraction {
  type: 'poll-reveal';
  /** Step id of the poll being answered. */
  pollStep: string;
  correct: string;
}

export type Interaction = PollInteraction | PollRevealInteraction;

// ---------- Diagrams ----------

/** Fields every diagram may have. */
interface DiagramBase {
  /** The diagram shows values that are not written in the notes (they came from `extra`). */
  filledByExtra?: boolean;
}

export interface AgendaDiagram extends DiagramBase {
  type: 'agenda';
  items: string[];
  active?: number;
  highlightItem?: number;
  highlightLabel?: string;
}

export interface PollDiagram extends DiagramBase {
  type: 'poll';
}

export interface FactorColumn {
  number: number;
  factors: number[];
  label?: string;
}

export interface CrossOut {
  column: number;
  factors: number[];
  reason: string;
}

export interface FactorColumnsDiagram extends DiagramBase {
  type: 'factor-columns';
  columns: FactorColumn[];
  highlight?: number;
  result?: number;
  crossOut?: CrossOut;
}

export type NumberLineItemKind = 'prime' | 'marker' | 'gap';

export interface NumberLineItem {
  label: string;
  kind?: NumberLineItemKind;
  highlighted?: boolean;
}

export interface NumberLineArrow {
  from: number;
  to: number;
  label: string;
}

export interface NumberLineDiagram extends DiagramBase {
  type: 'number-line';
  items: NumberLineItem[];
  highlightRange?: [number, number];
  pairs?: [number, number][];
  pairLabel?: string;
  arrow?: NumberLineArrow;
  verdict?: string;
}

export interface ModuleGroup {
  name: string;
  items: string[];
}

export interface ModuleMapDiagram extends DiagramBase {
  type: 'module-map';
  groups: ModuleGroup[];
}

export interface TimelineDiagram extends DiagramBase {
  type: 'timeline';
}

/** Every diagram type described in docs/LESSON_FORMAT.md. */
export type KnownDiagram =
  | AgendaDiagram
  | PollDiagram
  | FactorColumnsDiagram
  | NumberLineDiagram
  | ModuleMapDiagram
  | TimelineDiagram;

export type KnownDiagramType = KnownDiagram['type'];

/**
 * App-internal, NOT part of the file format: a diagram whose `type` the app does not
 * know yet. The validator produces this instead of rejecting the lesson, so the
 * renderer can show a visible placeholder box naming `originalType` (see CLAUDE.md).
 */
export interface UnsupportedDiagram {
  type: 'unsupported';
  originalType: string;
  filledByExtra?: boolean;
}

export type Diagram = KnownDiagram | UnsupportedDiagram;

// ---------- Practice ----------

export type PracticeLevel = 'easy' | 'medium' | 'hard' | 'thinking';

export interface PracticeQuestion {
  level: PracticeLevel;
  q: string;
  answer: string;
}

export interface Practice {
  label: string;
  note: string;
  questions: PracticeQuestion[];
}
