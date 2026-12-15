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
  /** The course roadmap from the notes (a module map and its notes page), shown on the home page
   * when it is not a step of the lesson. */
  roadmap?: { page: number; diagram: ModuleMapDiagram };
}

// ---------- Section & Step ----------

export interface LessonGoal {
  kind: 'problem' | 'concept' | 'about';
  text: string;
  page?: number;
}
export interface GlossaryEntry { term: string; meaning: string }

export interface Section {
  goal?: LessonGoal;
  glossary?: GlossaryEntry[];
  id: string;
  title: string;
  steps: Step[];
}

/** The callout card an extra item goes in (docs/UI_V2_4.md section 5). */
export type ExtraKind = 'picture' | 'remember' | 'watch' | 'cpp' | 'extra';
export type ExtraItem = string | { text: string; kind: ExtraKind };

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
  /** Step heading; also the step's name in the step list. */
  title: string;
  /** Guide layer: one sentence about what this step is about (≤ 160 characters). Not from the notes. */
  intro?: string;
  /** INTRO, CONCEPT, THINK, ... Any string is allowed. */
  tag: string;
  source: StepSource;
  /** Mentor's content. Render verbatim, one string per line. Empty if and only if `extraOnly`. */
  notes: string[];
  /** Added content, NOT from the notes. Always labeled Extra. A string, or { text, kind } for its callout card. */
  extra?: ExtraItem[];
  /** Added explanation that gives the answer away (Extra): hidden until the `predict` is answered. */
  answer?: string[];
  /** The whole step is added content (e.g. a "Try it" step). Labeled as Extra. */
  extraOnly?: boolean;
  /** Question for the mentor. Visible only in Review mode. */
  reviewFlag?: string;
  interaction?: Interaction;
  code?: CodeBlock;
  diagram: Diagram;
  /** "What it should be": the target time / space complexity of this step's code (docs/COMPLEXITY.md). */
  complexity?: { time: ComplexityTarget; space: ComplexityTarget };
  /** How to test a student's version of this step's code (correctness check). */
  problem?: Problem;
}

export interface ComplexityTarget {
  /** Big-O text, e.g. "O(√N)", or "INFINITE" for code that never ends. */
  value: string;
  /** "notes": the notes state it (with `page` and their words in `basis`); "extra": written by us. */
  source: 'notes' | 'extra';
  page?: number;
  basis?: string;
}

/** A sample input: a number, text, true / false, or an array (2D: an array of arrays). */
export type ArgValue = number | string | boolean | number[] | number[][];

export interface Problem {
  /** Reference code (default: this step's code). */
  reference?: string;
  /** Allowed range per parameter, e.g. { N: [1, 1000000000] }. */
  constraints?: Record<string, [number, number]>;
  edgeCases?: Record<string, ArgValue>[];
  tests?: { args: Record<string, ArgValue>; expect?: ArgValue; expectOutput?: string }[];
  /** Input generators for arrays / strings ("random", "sorted", …). */
  inputs?: Record<string, string[]>;
  /** Whole programs (main): the Input box text, and the exact output. */
  stdin?: string;
  expectOutput?: string;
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

/** "Guess first" for exercises and homework: pick an option, then the answer is revealed. */
export interface PredictInteraction {
  type: 'predict';
  question: string;
  options: string[];
  /** Index of the right option. */
  correct: number;
  why?: string;
}

export type Interaction = PollInteraction | PollRevealInteraction | PredictInteraction;

// ---------- Diagrams ----------

/** Fields every diagram may have. */
interface DiagramBase {
  /** The diagram shows values that are not written in the notes (they came from `extra`). */
  filledByExtra?: boolean;
  /** UI v2.4: "How to read it" lines (1–3, at most 60 characters each); default: the type's own. */
  key?: string[];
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

export interface FactorColumnsDiagram extends AnimatedBase {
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

/** One frame of an animated number line: what to show (cumulative) and what to say. */
export interface NumberLineScriptEntry {
  /** "item:i", "band", "pair:i", "arrow", "verdict", "highlight:i". */
  show: string[];
  say: string;
}

/** A big bracket around items from..to; "[" / "]" include that end, "(" / ")" leave it out. */
export interface NumberLineBracket {
  from: number;
  to: number;
  left: '[' | '(';
  right: ']' | ')';
}

export interface NumberLineDiagram extends AnimatedBase {
  type: 'number-line';
  bracket?: NumberLineBracket;
  /** Makes the number line animated: one frame per entry. */
  script?: NumberLineScriptEntry[];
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
  say?: string;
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
  /** Time per frame at 1x speed (with narration: at least 1800). */
  intervalMs?: number;
  /** Narration shown on frame 1 (an opening line). */
  intro?: string;
}

/** Fields every animated diagram may have. */
interface AnimatedBase extends DiagramBase {
  animation?: AnimationSettings;
  /** Replaces the computed / data narration: exactly one string per frame. */
  narration?: string[];
}

export interface CardSortDiagram extends AnimatedBase {
  type: 'card-sort';
  title?: string;
  /** The cards in their jumbled order, as in the notes. */
  cards: string[];
  /** The same cards in the correct order. */
  order: string[];
  state: 'jumbled' | 'sorted';
  /** One short reason per card, in `order` order, added to that card's narration. */
  reasons?: string[];
  /** Only with `jumbled`: the reader taps cards to number them, then Check / Reset. */
  interactive?: boolean;
}

export interface GroupingGroup {
  name: string;
  items: string[];
  /** Narration when this group fills. */
  say?: string;
}

export interface LegendRow {
  from: string;
  to: string;
  say: string;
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
  /** Narration for the frame where this line appears. */
  say?: string;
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
  say?: string;
  /** Added by "Change the numbers" (src/lib/ownNumbers.ts): the student's own example. */
  mine?: boolean;
}

export interface TraceTableDiagram extends AnimatedBase {
  type: 'trace-table';
  header?: string;
  columns: string[];
  rows: TraceRow[];
  footer?: string;
  fix?: string;
  /** Narration for the fix frame (required with fix). */
  fixSay?: string;
  /** Narration for the footer frame (required with footer). */
  footerSay?: string;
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
  say?: string;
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

// ---------- Class 3: env-compare, power-ladder, pair-sum, loop-run ----------

export interface EnvCell {
  /** Big: "15 sec". */
  time: string;
  /** Under it, in braces: "{Windows XP}". */
  env?: string;
  /** Written on the arrow coming into this cell: "upgrading to Mac M5". */
  change?: string;
}

export interface EnvCompareDiagram extends AnimatedBase {
  type: 'env-compare';
  columns: { name: string }[];
  rows: { cells: EnvCell[]; say: string }[];
}

export interface PowerLadderDiagram extends AnimatedBase {
  type: 'power-ladder';
  base: number;
  target: number;
}

export interface PairSumDiagram extends AnimatedBase {
  type: 'pair-sum';
  /** A number (≥ 7), or "N" for the general version. */
  n: number | 'N';
  /** Terms drawn at each end (default 3); the middle is "…". */
  show?: number;
}

export type LoopCond = '<' | '<=' | '>' | '>=';
export type LoopUpdate = '++' | '--' | '*2' | '/2';

export interface Loop {
  var: string;
  kind?: 'for' | 'while';
  /** A number, "N", "M", or an enclosing loop's variable. */
  start: number | string;
  cond: LoopCond;
  bound: number | string;
  update: LoopUpdate;
  /** An inner loop that runs inside every iteration of this one. */
  body?: Loop;
  /** Inner loops only: the variable is created once before the outer loop and never reset. */
  declaredOutside?: boolean;
  /** What the body prints, shown next to the loop. */
  label?: string;
}

/** Lines of step.code to highlight for one loop. */
export interface LoopSyncLines {
  check: number;
  update?: number;
  body?: number;
}

export interface LoopRunDiagram extends AnimatedBase {
  type: 'loop-run';
  /** Sample value for N (and M). */
  n: number;
  m?: number;
  loops: Loop[];
  /** Loops running more than this many times are shown compressed (default 12). */
  compress?: number;
  /** Per loop variable: its check / update / body lines; `end`: the line after the loops. */
  codeSync?: Record<string, LoopSyncLines | number>;
  /** Extra: the answers written into "# Outer loop / # Inner loop / # Total" on the last frame. */
  summary?: LoopSummary;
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
  | SyllabusDiagram
  | EnvCompareDiagram
  | PowerLadderDiagram
  | PairSumDiagram
  | LoopRunDiagram
  | CodeRunDiagram
  | GrowthChartDiagram
  | OrderLadderDiagram
  | TermShareDiagram
  | SpaceTallyDiagram
  | TleCheckDiagram
  | IoBoxDiagram;

/** Memory of a function, variable by variable (Class 6): red = input / output, blue = auxiliary. */
export interface SpaceTallyDiagram extends AnimatedBase {
  type: 'space-tally';
  /** Sample N, to show real byte counts next to the formulas. */
  n: number;
  /** In order. `line`: the line of step.code to highlight (parameters are on line 1); `bytes`: a formula in N. */
  items: { line: number; decl: string; bytes: string; kind: 'input' | 'output' | 'aux'; say?: string }[];
  aux: { expr: string; text: string; bigO: string };
  total?: { expr: string; text: string; bigO: string };
}

/** "Will it TLE?": iterations of several complexities at one N, against 10⁸ per second. */
export interface TleCheckDiagram extends AnimatedBase {
  type: 'tle-check';
  n: number;
  exprs: { label: string; expr: string }[];
  interactive?: boolean;
}

/** Input → [algorithm] → Output (static). */
export interface IoBoxDiagram extends DiagramBase {
  type: 'io-box';
  left: string;
  right: string;
  middle: string[];
  title?: string;
}

/** A curve of a growth chart: a formula in N (src/lib/mathExpr.ts). */
export interface GrowthFunction {
  label: string;
  expr: string;
  color?: 'green' | 'red' | 'blue' | 'purple';
}

/** Iteration counts plotted against N (Class 5, page 2). */
export interface GrowthChartDiagram extends AnimatedBase {
  type: 'growth-chart';
  functions?: GrowthFunction[];
  /** Tabs, each a set of functions (use either `functions` or `variants`). */
  variants?: { name: string; functions: GrowthFunction[]; note?: string }[];
  xMin?: number;
  xMax: number;
  scale?: 'linear' | 'log';
  crossover?: boolean;
  regions?: boolean;
  probes?: number[];
  interactive?: boolean;
}

/** "Higher order terms": each term's value at one N, as bars on a log scale. */
export interface OrderLadderDiagram extends AnimatedBase {
  type: 'order-ladder';
  terms: { label: string; expr: string }[];
  n: number;
  expand?: { term: number; text: string }[];
  interactive?: boolean;
}

/** How much of the total each term is, for growing N. */
export interface TermShareDiagram extends AnimatedBase {
  type: 'term-share';
  terms: { label: string; expr: string }[];
  ns: number[];
  interactive?: boolean;
}

/** The notes' "# Outer loop / # Inner loop / # Total" slots, filled on the last frame. */
export interface LoopSummary {
  outer?: string;
  inner?: string;
  total?: string;
  /** "notes": the mentor's own answers (with `page`), in the notes' style; "extra" (default): ours. */
  source?: 'notes' | 'extra';
  page?: number;
}

/** Runs the step's code with the playground interpreter and animates the real execution. */
export interface CodeRunDiagram extends DiagramBase {
  type: 'code-run';
  /** Sample inputs (arrays as JSON arrays). Use either `args` or `scenarios`. */
  args?: Record<string, ArgValue>;
  /** Tabs like "Best case" / "Worst case": each runs the code with its own args. */
  scenarios?: { label: string; args: Record<string, ArgValue>; say?: string }[];
  /** A runnable version when the notes' code is not valid C++ as written. */
  runAs?: string;
  runAsNote?: string;
  view?: 'iterations' | 'trace';
  /** `source` is required here (checked by the schema). */
  summary?: LoopSummary;
  /** Expected to loop forever with these args. */
  infinite?: boolean;
  animation?: AnimationSettings;
  /** Function to run; "main" runs the whole program (no args). Default: the first non-main function. */
  entry?: string;
  /** The program's Input box (scanf / cin). */
  stdin?: string;
  /** "boxes": the call stack as the notes draw it, one box per call with its own variables. */
  callStack?: 'boxes';
  /** Exact text the run prints (for `runAs` when it is set). Checked by check:lessons. */
  expectOutput?: string;
  /** The step's code stops with an error on this line (of step.code) whose message contains `text`. */
  expectError?: { line: number; text: string };
  /** With a runtime `expectError`: what is printed before the stop. */
  outputBefore?: string;
  /** The run warns on this line (of step.code) with a message containing `text`, and still runs. */
  expectWarning?: { line: number; text: string };
  /** The entry function's return value for `args`. */
  expectReturn?: number | boolean;
}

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

/** A real problem to solve on a judge site (Part 31): classwork or homework, with its link. */
export interface PracticeProblem {
  name: string;
  /** https only */
  url: string;
  type: 'classwork' | 'homework';
  difficulty: 'easy' | 'medium' | 'hard';
  platform: 'gfg' | 'leetcode' | 'interviewbit' | 'hackerrank';
}

export interface Practice {
  label: string;
  note: string;
  questions: PracticeQuestion[];
  /** Problems to solve on GFG / LeetCode / …, shown as links (Extra, not the notes). */
  problems?: PracticeProblem[];
}
