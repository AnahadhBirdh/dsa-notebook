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
  /** Named data shared by several steps (e.g. a big table). A diagram refers to it by name. */
  datasets?: Record<string, unknown>;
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
  /** Lines separated by "\n". */
  content: string;
  source?: string;
}

export interface Step {
  id: string;
  title: string;
  /** INTRO, CONCEPT, THINK, ... Any string is allowed. */
  tag: string;
  source: StepSource;
  /** Mentor's content. Render verbatim, one string per line. Empty if and only if `extraOnly`. */
  notes: string[];
  /** Added content, NOT from the notes. Always render inside the labeled Extra box. */
  extra?: string[];
  /** The whole step is added content (e.g. a "Try it" step). Labeled as Extra, hidden in Notes only. */
  extraOnly?: boolean;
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

// ---------- Animated diagrams (docs/LESSON_FORMAT.md, "Animation") ----------

export interface AnimationSettings {
  /** Default true: play once when the step opens. */
  autoplay?: boolean;
  /** Default 900: time per frame at 1x speed. */
  intervalMs?: number;
}

/** Fields every animated diagram may have. */
interface AnimatedBase extends DiagramBase {
  animation?: AnimationSettings;
}

export interface CardSortDiagram extends AnimatedBase {
  type: 'card-sort';
  title?: string;
  /** The cards in their jumbled order, as in the notes. */
  cards: string[];
  /** The same cards in the correct order. */
  order: string[];
  state: 'jumbled' | 'sorted';
  /** Only with `jumbled`: the reader taps cards to number them, then Check / Reset. */
  interactive?: boolean;
}

export interface GroupingGroup {
  name: string;
  items: string[];
}

export interface LegendRow {
  from: string;
  to: string;
}

export interface GroupingDiagram extends AnimatedBase {
  type: 'grouping';
  pileLabel?: string;
  groups: GroupingGroup[];
  columns?: number;
  startGrouped?: boolean;
  legend?: LegendRow[];
}

export type StackAction = 'push' | 'pop';

export interface StackFrame {
  /** Bottom → top. */
  items: string[];
  waiting?: string[];
  action?: StackAction;
  actionItem?: string;
  caption?: string;
  /** This frame is not in the notes: show an "Extra" chip on it. */
  extra?: boolean;
}

export interface StackDiagram extends AnimatedBase {
  type: 'stack';
  topLabel?: string;
  frames: StackFrame[];
}

export type HighlightColor = 'green' | 'orange' | 'red' | 'blue';

export interface DerivationLine {
  text: string;
  highlight?: HighlightColor;
  note?: string;
}

export interface DerivationDiagram extends AnimatedBase {
  type: 'derivation';
  lines: DerivationLine[];
}

/** 1-based line numbers in the step's `code.content`, highlighted as the animation runs. */
export interface CodeSync {
  init?: number;
  loop?: number;
  check?: number;
  count?: number;
  countOne?: number;
  countTwo?: number;
  return?: number;
}

export interface FactorScanDiagram extends AnimatedBase {
  type: 'factor-scan';
  n: number;
  mode: 'brute' | 'pairs';
  highlightEnds?: boolean;
  codeSync?: CodeSync;
}

export interface FactorPairsDiagram extends AnimatedBase {
  type: 'factor-pairs';
  n: number;
  view: 'arcs' | 'table';
  focus?: number;
}

export type TraceRowStatus = 'ok' | 'false' | 'break' | 'error';

export interface TraceRow {
  cells: string[];
  status?: TraceRowStatus;
  markCell?: number;
}

export interface TraceTableDiagram extends AnimatedBase {
  type: 'trace-table';
  header?: string;
  columns: string[];
  rows: TraceRow[];
  footer?: string;
  fix?: string;
}

export interface TimeCompareRow {
  input: string;
  iterations: string;
  time: string;
  /** Only used for the bar length (log scale). */
  seconds: number;
  approach?: string;
  /** Page number, if the row comes from a different page than the step. */
  source?: number;
  ladder?: string[];
}

export interface TimeCompareDiagram extends AnimatedBase {
  type: 'time-compare';
  rows: TimeCompareRow[];
  footnote?: string;
}

/** Interactive, with its own controls (for `extraOnly` steps). */
export interface AlgoRaceDiagram extends DiagramBase {
  type: 'algo-race';
  defaultN: number;
  animateUpTo: number;
  maxExponent: number;
}

// ---------- graph-fire and syllabus (Class 2) ----------

export interface GraphFireNode {
  id: string;
  /** 0 … 100, traced from the notes' drawing. */
  x: number;
  y: number;
}

export interface GraphFireEdge {
  from: string;
  to: string;
  /** Length in km (> 0). */
  w: number;
}

export interface GraphFireDiagram extends AnimatedBase {
  type: 'graph-fire';
  nodes: GraphFireNode[];
  edges: GraphFireEdge[];
  source: string;
  mode: 'fire' | 'steps' | 'distances';
  edgeLabelSuffix?: string;
  labels?: Record<string, string>;
  labelPrefix?: string;
  sourceLabel?: string;
  showLegend?: boolean;
  showTable?: boolean;
  focusNode?: string;
  interactiveSource?: boolean;
}

export interface SyllabusClass {
  name: string;
  page: number;
  subtopics: string[];
}

export interface SyllabusModule {
  name: string;
  page: number;
  classes: SyllabusClass[];
}

/** The shape of a dataset used by `syllabus`. */
export interface SyllabusDataset {
  modules: SyllabusModule[];
}

export interface LessonLink {
  class: string;
  lessonId: string;
}

export interface SyllabusDiagram extends DiagramBase {
  type: 'syllabus';
  /** Name of an entry in `lesson.datasets`. */
  dataset: string;
  focusModule?: string;
  search?: boolean;
  lessonLinks?: LessonLink[];
}

/** Every diagram type described in docs/LESSON_FORMAT.md. */
export type KnownDiagram =
  | AgendaDiagram
  | PollDiagram
  | FactorColumnsDiagram
  | NumberLineDiagram
  | ModuleMapDiagram
  | TimelineDiagram
  | CardSortDiagram
  | GroupingDiagram
  | StackDiagram
  | DerivationDiagram
  | FactorScanDiagram
  | FactorPairsDiagram
  | TraceTableDiagram
  | TimeCompareDiagram
  | AlgoRaceDiagram
  | GraphFireDiagram
  | SyllabusDiagram;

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
