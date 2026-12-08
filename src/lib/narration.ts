// The guide layer's narration: what the narration box says on every frame of every animated or
// interactive diagram (docs/LESSON_FORMAT.md, "Narration" and "Narration templates").
//
// Rule: no silent frames. Where the text comes from:
//   1. computed types: the templates below, worded EXACTLY as in the doc (the mentor reviews the
//      wording once, there), filled with the real values of each frame;
//   2. data types: the lesson file (`say` on a line / row / group / legend row, `fixSay`,
//      `footerSay`, a stack frame's `caption`, a number-line script entry's `say`);
//   3. `narration` on a diagram overrides everything (one string per frame);
//   4. `animation.intro` opens frame 1.
// Text may contain **bold** parts (shown bold, and flashing with the value they name).
//
// The same functions give the components their text and give the schema / tests the frame
// counts, so the picture, the narration and the checks can never disagree.

import { explainTraceRow } from './beginnerTrace';
import { bruteScan, factorPairs, factors, pairsScan, roundGroups, type Scan, type ScanStep } from './factors';
import { adjacency, dijkstra, fireEvents, type DijkstraResult, type FireEvent } from './graph';
import { growthFrames, ladderFrames, termShareFrames } from './growth';
import { spaceFrames, tleFrames } from './space';
import { loopOfFrame, simulateLoops, updateText, wantsFineInner, type LoopFrame, type LoopRunResult } from './loops';
import type {
  CardSortDiagram,
  Diagram,
  FactorColumnsDiagram,
  GraphFireDiagram,
  Loop,
  LoopRunDiagram,
  Step,
} from '../types/lesson';

// ---------- helpers ----------

const list = (values: readonly (number | string)[]) => values.join(', ');

export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}

// ---------- factor-columns ----------

/**
 * Frames: 1 factors of a; 2 factors of b; 3 the common ones (only with highlight or crossOut);
 * 4 the result (only with result). Empty columns: 1 frame (needs a `narration` override).
 */
export function factorColumns(d: FactorColumnsDiagram): string[] {
  if (d.columns.length === 0) return [''];
  const texts = d.columns.map((col, k) =>
    k === 0
      ? `Factors of ${col.number}: every number that divides ${col.number} with no remainder: ${list(col.factors)}.`
      : `Factors of ${col.number}: ${list(col.factors)}.`,
  );
  const [a, b] = d.columns;
  if (d.crossOut && a && b) {
    const own = d.columns[d.crossOut.column] ?? a;
    const other = d.columns.find((_, k) => k !== d.crossOut?.column) ?? b;
    texts.push(`${list(d.crossOut.factors)} are factors of ${own.number} but do not divide ${other.number}, so they are crossed out.`);
  } else if (d.highlight !== undefined) {
    const common = d.columns.reduce<number[]>((acc, col, k) => (k === 0 ? [...col.factors] : acc.filter((f) => col.factors.includes(f))), []);
    texts.push(`Factors in both lists: ${list(common)}.`);
  }
  if (d.result !== undefined && a && b) {
    texts.push(`The highest common factor is **${d.result}**, so gcd(${a.number}, ${b.number}) = **${d.result}**.`);
  }
  return texts;
}

// ---------- card-sort ----------

/** sorted: one frame per card (that card travels into place), then a last frame with all in order. */
export function cardSort(d: CardSortDiagram): string[] {
  if (d.state !== 'sorted') return [''];
  const texts = d.order.map((card, k) => {
    const reason = d.reasons?.[k];
    return `${ordinal(k + 1)} step: **${card}**.${reason ? ` ${reason}` : ''}`;
  });
  texts.push(`All ${d.order.length} steps are in order. Same steps as before, now an algorithm.`);
  return texts;
}

export interface CardSortTapState {
  /** Cards tapped so far, in order. */
  picked: string[];
  checked: boolean;
  /** How many are in the right place (after Check). */
  right: number;
  total: number;
}

export function cardSortInteractive(state: CardSortTapState): string {
  if (state.checked) {
    return state.right === state.total
      ? `All ${state.total} in the right order. That is an algorithm!`
      : `**${state.right} of ${state.total}** are in the right place. Green ones are right; tap Reset and try again.`;
  }
  const last = state.picked[state.picked.length - 1];
  if (last === undefined) return 'Tap the cards in the order you would do them.';
  return `**${last}** is your step ${state.picked.length}.`;
}

// ---------- poll ----------

export function poll(choice: string | null): string {
  return choice === null
    ? 'Pick the answer you believe. There is no wrong guess yet: the proof will tell us.'
    : `You picked **${choice}**. Keep it in mind: the answer comes at the end of the proof.`;
}

export function pollReveal(correct: string, choice: string | null, pollStepNumber: number): string {
  if (choice === null) return `The answer is **${correct}**. (You did not answer the question at step ${pollStepNumber}.)`;
  return choice === correct
    ? `The answer is **${correct}**. You picked ${choice}: right!`
    : `The answer is **${correct}**. You picked ${choice}; the proof above shows why it is ${correct}.`;
}

// ---------- factor-scan ----------

export interface NarratedScan {
  scan: Scan;
  /** One sentence group per scan step (fine-grained: one event per frame). */
  say: string[];
}

function bruteText(n: number, s: ScanStep): string {
  const i = s.i ?? 0;
  switch (s.phase) {
    case 'init':
      return 'We start with **c = 0**. c will count the factors we find.';
    case 'start':
      return 'i starts at **1**.';
    case 'loop':
      return `Next loop round: **i = ${i}**. Is i <= N (${i} <= ${n})? Yes, so we go inside the loop.`;
    case 'update':
      return `i++ → i goes from ${i - 1} to **${i}**.`;
    case 'check': {
      const q = Math.floor(n / i);
      const r = s.remainder ?? n % i;
      return r === 0
        ? `Check ${n} % ${i}: ${n} ÷ ${i} = ${q} with remainder **0**. It divides exactly, so **${i} is a factor**.`
        : `Check ${n} % ${i}: ${n} ÷ ${i} = ${q} with remainder **${r}**. Not 0, so ${i} is not a factor. Nothing changes.`;
    }
    case 'count':
      return `c++ → c goes from **${s.c - 1}** to **${s.c}**.`;
    case 'stop':
      return `i becomes ${n + 1}. Is ${n + 1} <= ${n}? No, so the loop stops.`;
    case 'return':
      return `return c → **${s.c}**. ${n} has ${s.c} factors, and the loop ran ${n} times: N iterations.`;
    default:
      return '';
  }
}

function pairsText(n: number, s: ScanStep, iterations: number): string {
  const i = s.i ?? 0;
  switch (s.phase) {
    case 'init':
      return 'We start with **c = 0**. c will count the factors we find.';
    case 'start':
      return 'i starts at **1**.';
    case 'loop':
      return `Next loop round: **i = ${i}**. Is i*i <= N? ${i}×${i} = ${i * i} <= ${n}. Yes, so we go inside.`;
    case 'update':
      return `i++ → i goes from ${i - 1} to **${i}**.`;
    case 'check': {
      const r = s.remainder ?? n % i;
      if (r !== 0) return `${n} % ${i} = ${r}. Not 0, so neither ${i} nor a partner is a factor.`;
      const partner = n / i;
      return partner === i
        ? `${n} % ${i} = 0, and ${n} / ${i} = ${i}: the partner is the **same number**. Count it only once.`
        : `${n} % ${i} = 0, so ${i} is a factor, and so is its partner ${n} / ${i} = **${partner}**. Two factors found at once.`;
    }
    case 'countTwo':
      return `c = c + 2 → c goes from **${s.c - 2}** to **${s.c}** (counting ${i} and ${n / i}).`;
    case 'countOne':
      return `c = c + 1 → c goes from **${s.c - 1}** to **${s.c}** (counting ${i} once).`;
    case 'stop':
      return `Next, i = ${i}: ${i}×${i} = ${i * i} > ${n}, so the loop stops. Every number above √${n} has already been counted as a partner.`;
    case 'return':
      return `return c → **${s.c}**. Only ${iterations} loop rounds instead of ${n}: that is the √N saving.`;
    default:
      return '';
  }
}

export function factorScanBrute(n: number): NarratedScan {
  const scan = bruteScan(n);
  return { scan, say: scan.steps.map((s) => bruteText(n, s)) };
}

export function factorScanPairs(n: number): NarratedScan {
  const scan = pairsScan(n);
  return { scan, say: scan.steps.map((s) => pairsText(n, s, scan.iterations)) };
}

export interface ScanFrame {
  step: ScanStep;
  /** Index of the step in scan.steps (fine view) or of the group's last step (round view). */
  index: number;
  say: string;
}

/**
 * The frames factor-scan shows: with code (step by step with codeSync) one event per frame; without
 * code one frame per loop round, whose narration joins that round's sentences.
 */
export function factorScanFrames(n: number, mode: 'brute' | 'pairs', fine: boolean): { scan: Scan; frames: ScanFrame[] } {
  const narrated = mode === 'brute' ? factorScanBrute(n) : factorScanPairs(n);
  const { scan, say } = narrated;
  if (fine) return { scan, frames: scan.steps.map((step, index) => ({ step, index, say: say[index] ?? '' })) };
  return {
    scan,
    frames: roundGroups(scan).map((group) => {
      const index = group[group.length - 1] ?? 0;
      return { step: scan.steps[index] as ScanStep, index, say: group.map((k) => say[k]).join(' ') };
    }),
  };
}

// ---------- factor-pairs ----------

export function factorPairsTable(n: number): string[] {
  const texts = factors(n).map((i) => {
    const j = n / i;
    return i <= j
      ? `${i} × ${j} = ${n}. Is ${i} <= ${j}? **Yes**: this row goes in the green block.`
      : `${i} × ${j} = ${n}. Is ${i} <= ${j}? **No**. This pair is (${j}, ${i}) again, already found above, just reversed.`;
  });
  texts.push('Every pair below the green block repeats one above it. So we only need the rows where i <= N/i.');
  return texts;
}

export function factorPairsArcs(n: number): string[] {
  return factorPairs(n).map(([i, j]) =>
    i === j ? `${i} × ${i} = ${n}: ${i} is its own partner.` : `${i} × ${j} = ${n}: **${i}** and **${j}** are partners.`,
  );
}

// ---------- graph-fire ----------

type Namer = (id: string) => string;

export function graphFireText(e: FireEvent, name: Namer): string {
  switch (e.kind) {
    case 'start':
      return `t = 0: **${name(e.v)}** blasts. Fire starts running into every pipe connected to it.`;
    case 'setout':
      return `Fire leaves ${name(e.u ?? '')} towards ${name(e.v)}: ${e.tu} + ${e.w} km = arrives at **t = ${e.arrives}**.`;
    case 'update':
      return `A faster fire is coming to ${name(e.v)}: ${e.tu} + ${e.w} = **${e.arrives}**, earlier than ${e.old}. ${name(e.v)}'s time changes ${e.old} → **${e.arrives}**.`;
    case 'slower':
      return `Fire from ${name(e.u ?? '')} would reach ${name(e.v)} at ${e.arrives}, but ${name(e.v)} already expects fire at ${e.old}. Too late: ignore it.`;
    case 'blast':
      return `t = ${e.t}: fire reaches **${name(e.v)}** first (from ${name(e.u ?? '')}). ${name(e.v)} blasts.`;
    case 'end':
      return 'All bunks have blasted. The table shows each blast time.';
  }
}

export function graphFire(d: GraphFireDiagram, source = d.source): { result: DijkstraResult; events: FireEvent[]; say: string[] } {
  const name = (id: string) => d.labels?.[id] ?? id;
  const result = dijkstra(d.nodes, d.edges, source);
  const events = fireEvents(result, d.edges, source);
  return { result, events, say: events.map((e) => graphFireText(e, name)) };
}

/** One frame of steps mode: what it says and what the picture shows. */
export interface GraphStepFrame {
  kind: 'blast' | 'neighbour' | 'end';
  say: string;
  /** Round number (1-based); 0 on the end frame. */
  round: number;
  /** The bunk blasted in this round. */
  blasting: string | null;
  /** neighbour frames: the neighbour being checked (its pipe is highlighted too). */
  neighbour: string | null;
  /** After this frame: the times each bunk has been given (old ones struck) and who has blasted. */
  times: Record<string, number[]>;
  blasted: string[];
}

/**
 * Steps mode, one short frame at a time: per round, first a frame that lists the waiting bunks
 * (smallest time first) and blasts the one with the least time, then one frame per neighbour
 * (update / no change / already blasted). Last: "Every bunk is blasted."
 */
export function graphStepFrames(d: GraphFireDiagram, source = d.source): GraphStepFrame[] {
  const name = (id: string) => d.labels?.[id] ?? id;
  const result = dijkstra(d.nodes, d.edges, source);
  const adj = adjacency(d.edges);
  const order = new Map(d.nodes.map((n, k) => [n.id, k]));
  const time: Record<string, number> = { [source]: 0 };
  const times: Record<string, number[]> = { [source]: [0] };
  const blasted: string[] = [];
  const frames: GraphStepFrame[] = [];
  const snapshot = () => ({
    times: Object.fromEntries(Object.entries(times).map(([k, v]) => [k, [...v]])),
    blasted: [...blasted],
  });

  result.rounds.forEach((round, k) => {
    const waiting = d.nodes
      .filter((n) => !blasted.includes(n.id) && time[n.id] !== undefined)
      .sort((a, b) => (time[a.id] ?? 0) - (time[b.id] ?? 0) || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
      .map((n) => `${name(n.id)} (${time[n.id]})`);
    const v = round.blasted;
    const t = time[v] ?? round.time;
    blasted.push(v);
    frames.push({
      kind: 'blast',
      round: k + 1,
      blasting: v,
      neighbour: null,
      say: `Round ${k + 1}. Waiting bunks and their times: ${list(waiting)}. The least time is **${name(v)} (${t})**, so we blast ${name(v)}.`,
      ...snapshot(),
    });
    for (const { to: x, w } of adj.get(v) ?? []) {
      let say: string;
      if (blasted.includes(x)) {
        say = `Neighbour ${name(x)} is already blasted. Skip.`;
      } else {
        const t2 = t + w;
        const old = time[x];
        if (old === undefined || t2 < old) {
          say = `Neighbour ${name(x)}: ${t} + ${w} = ${t2}, better than ${old === undefined ? 'no time yet' : old} → update ${name(x)} to **${t2}**.`;
          time[x] = t2;
          (times[x] ??= []).push(t2);
        } else {
          say = `Neighbour ${name(x)}: ${t} + ${w} = ${t2}, not better than ${old} → no change.`;
        }
      }
      frames.push({ kind: 'neighbour', round: k + 1, blasting: v, neighbour: x, say, ...snapshot() });
    }
  });
  frames.push({ kind: 'end', round: 0, blasting: null, neighbour: null, say: 'Every bunk is blasted. Each time is now final.', ...snapshot() });
  return frames;
}

/** Steps mode narration, one string per frame (see graphStepFrames). */
export function graphSteps(d: GraphFireDiagram, source = d.source): string[] {
  return graphStepFrames(d, source).map((f) => f.say);
}

/** Distances mode: one node per frame, in blast order, with its shortest route. */
export function graphDistances(d: GraphFireDiagram, source = d.source): string[] {
  const name = (id: string) => d.labels?.[id] ?? id;
  const result = dijkstra(d.nodes, d.edges, source);
  const weight = (a: string, b: string) => d.edges.find((e) => (e.from === a && e.to === b) || (e.from === b && e.to === a))?.w ?? 0;
  return result.order.map((v) => {
    const path: string[] = [];
    for (let at: string | null = v; at !== null; at = result.parent[at] ?? null) path.unshift(at);
    const legs = path.slice(1).map((id, k) => weight(path[k] ?? id, id));
    const route = path.map(name).join(' → ') + (legs.length > 0 ? ` (${legs.join(' + ')})` : '');
    return `d(${name(v)}) = **${result.dist[v]}**: shortest route ${route}.`;
  });
}

// ---------- algo-race ----------

export interface RaceState {
  n: number;
  /** Numbers checked so far (loop rounds) and c, for each code. */
  i1: number;
  c1: number;
  i2: number;
  c2: number;
  done1: boolean;
  done2: boolean;
}

export function algoRace(s: RaceState): string {
  if (s.done1 && s.done2) return `Both found **${s.c1}** factors. Rounds: ${s.n} vs ${s.i2}.`;
  if (s.done2) return `countFactorsOpt finished in ${s.i2} rounds. countfactor still has ${s.n - s.i1} to go.`;
  return `countfactor has checked ${s.i1} numbers (c = ${s.c1}). countFactorsOpt has checked ${s.i2} (c = ${s.c2}).`;
}

// ---------- power-ladder ----------

const SUBSCRIPT = '₀₁₂₃₄₅₆₇₈₉';
/** The base as a subscript: log₂, log₁₀. */
export const subscript = (n: number) => String(n).replace(/\d/g, (d) => SUBSCRIPT[Number(d)] ?? d);

/** The powers climbed: base¹, base², … up to the first that reaches or passes the target. */
export function ladderPowers(base: number, target: number): number[] {
  const powers: number[] = [];
  for (let v = base; ; v *= base) {
    powers.push(v);
    if (v >= target || powers.length > 60) return powers;
  }
}

export function powerLadder(base: number, target: number): string[] {
  const powers = ladderPowers(base, target);
  return powers.map((value, i) => {
    const k = i + 1;
    if (value < target) return `${base}^${k} = **${value}**. Still less than ${target}, keep multiplying by ${base}.`;
    if (value === target) {
      return `${base}^${k} = ${target} exactly. So log${subscript(base)}(${target}) = **${k}**: we raise ${base} to ${k} to get ${target}.`;
    }
    const low = powers[i - 1] ?? 1;
    return `${base}^${k - 1} = ${low} < ${target} < ${value} = ${base}^${k}. So log${subscript(base)}(${target}) is ${k - 1}.something, **≈ ${k - 1}**.`;
  });
}

// ---------- pair-sum ----------

/** The 8 frames of the pairing trick, for a number n or the letter "N". */
export function pairSum(n: number | 'N'): string[] {
  const N = n === 'N';
  const minus = (k: number) => (N ? `(N − ${k})` : String((n as number) - k));
  const plus1 = N ? 'N + 1' : String((n as number) + 1);
  const product = N ? 'N × (N + 1)' : `${n} × ${plus1}`;
  const nn = String(n);
  return [
    `Write the sum the normal way: S = 1 + 2 + 3 + … + ${nn}.`,
    `Write the same sum backwards under it: S = ${nn} + ${minus(1)} + … + 1.`,
    `Add the first column: 1 + ${nn} = **${plus1}**.`,
    `Second column: 2 + ${minus(1)} = **${plus1}** again.`,
    `Third column: 3 + ${minus(2)} = **${plus1}**. Every column gives the same total.`,
    `Even the last columns: ${nn} + 1 = **${plus1}**.`,
    `There are ${nn} columns, each worth ${plus1}. Adding both rows: **2S = ${product}**.`,
    N ? 'Divide by 2: **S = N(N + 1) / 2**.' : `Divide by 2: **S = ${n} × ${plus1} / 2 = ${((n as number) * ((n as number) + 1)) / 2}**.`,
  ];
}

// ---------- loop-run ----------

function findLoop(loops: Loop[], name: string): Loop | undefined {
  for (const l of loops) {
    if (l.var === name) return l;
    if (l.body) {
      const inner = findLoop([l.body], name);
      if (inner) return inner;
    }
  }
  return undefined;
}

function startText(loop: Loop, value: number): string {
  return typeof loop.start === 'string' && (loop.start === 'N' || loop.start === 'M')
    ? `${loop.var} = ${loop.start} = **${value}**.`
    : `${loop.var} starts at **${value}**.`;
}

/** One frame = one code event (docs/LESSON_FORMAT.md, loop-run "Narration templates"). */
export function loopFrameText(d: LoopRunDiagram, f: LoopFrame, result: LoopRunResult): string {
  const loop = loopOfFrame(d, f);
  const outer = d.loops[f.loop] as Loop;
  const bound = String(loop.bound);
  const test = `is ${loop.var} ${loop.cond} ${bound}? ${f.value} ${loop.cond} ${f.boundValue}`;
  const text = ((): string => {
    switch (f.kind) {
      case 'init':
        return startText(loop, f.value ?? 0);
      case 'check-true':
        return `Check: ${test} → **yes**, so we run the body.`;
      case 'body':
        return loop.label ? `Body runs: ${loop.label}. That is iteration **${f.k}**.` : `The body runs: iteration **${f.k}**.`;
      case 'update':
        return `${updateText(loop)} → ${loop.var} goes from ${f.old} to **${f.value}**.`;
      case 'check-false':
        return `Check: ${test} → **no**, the loop stops. It ran **${f.k}** times.`;
      case 'gap':
        return `… the same check → body → update happens for ${f.skipped} more values of ${f.var} …`;
      case 'infinite':
        return `${updateText(loop)} → ${loop.var} is still **${f.value}**. It never changes, so ${loop.var} ${loop.cond} ${bound} stays true forever. **Infinite loop**.`;
      case 'inner': {
        if (f.k === 0 && loop.declaredOutside) {
          return `Inside, for ${outer.var} = **${f.value}**: ${loop.var} is already ${f.innerStart} (it was never reset), so the inner loop runs **0** times.`;
        }
        return `Inside, for ${outer.var} = **${f.value}**: ${loop.var} runs ${list(f.innerValues)} → **${f.k}** iterations.`;
      }
      case 'summary': {
        const outerCount = result.counts[f.loop] ?? 0;
        const innerTotal = result.innerTotals[f.loop] ?? 0;
        return `Outer loop: **${outerCount}**. Inner loop: **${innerTotal}** in total. Together: **${outerCount + innerTotal}** iterations.`;
      }
    }
  })();
  return f.previousLoopCount !== null ? `The first loop is done after ${f.previousLoopCount} iterations. Now the next loop starts. ${text}` : text;
}

/** loop-run: the simulated frames and one narration per frame. `hasCode`: the step shows code. */
export function loopRun(d: LoopRunDiagram, hasCode = false): { result: LoopRunResult; say: string[] } {
  const result = simulateLoops(d, { fineInner: wantsFineInner(d, hasCode) });
  return { result, say: result.frames.map((f) => loopFrameText(d, f, result)) };
}

export { findLoop };

// ---------- every animated diagram: one text per frame ----------

/** The step's diagram shows code with codeSync: factor-scan goes one event per frame. */
export function isFineScan(diagram: Diagram, step: Pick<Step, 'code'>): boolean {
  return diagram.type === 'factor-scan' && diagram.codeSync !== undefined && step.code !== undefined;
}

/**
 * The narration of every frame BEFORE the `narration` override and `animation.intro` are applied
 * (so its length is the diagram's frame count). null = the type is not animated.
 */
export function baseNarration(diagram: Diagram, step: Pick<Step, 'code'>): string[] | null {
  switch (diagram.type) {
    case 'factor-columns':
      return factorColumns(diagram);
    case 'card-sort':
      return diagram.state === 'sorted' ? cardSort(diagram) : null;
    case 'derivation':
      return diagram.lines.map((l) => l.say ?? '');
    case 'trace-table':
      return [
        ...diagram.rows.map((r) => explainTraceRow(diagram, r)),
        ...(diagram.footer !== undefined ? [diagram.footerSay ?? ''] : []),
        ...(diagram.fix !== undefined ? [diagram.fixSay ?? ''] : []),
      ];
    case 'grouping':
      return [
        // Frame 1: the pile (or the arranged grid); opened by animation.intro, else the pile label.
        diagram.startGrouped ? '' : diagram.pileLabel ? `${diagram.pileLabel}.` : '',
        ...(diagram.startGrouped ? [] : diagram.groups.map((g) => g.say ?? '')),
        ...(diagram.legend ?? []).map((l) => l.say),
      ];
    case 'stack':
      return diagram.frames.map((f) => f.caption ?? '');
    case 'time-compare':
      return diagram.rows.map((r) => r.say ?? '');
    case 'number-line':
      return diagram.script ? diagram.script.map((e) => e.say) : null;
    case 'factor-scan':
      return factorScanFrames(diagram.n, diagram.mode, isFineScan(diagram, step)).frames.map((f) => f.say);
    case 'factor-pairs':
      return diagram.view === 'table' ? factorPairsTable(diagram.n) : factorPairsArcs(diagram.n);
    case 'graph-fire':
      return diagram.mode === 'fire' ? graphFire(diagram).say : diagram.mode === 'steps' ? graphSteps(diagram) : graphDistances(diagram);
    case 'env-compare':
      return diagram.rows.map((r) => r.say);
    case 'power-ladder':
      return powerLadder(diagram.base, diagram.target);
    case 'pair-sum':
      return pairSum(diagram.n);
    case 'loop-run':
      return loopRun(diagram, step.code !== undefined).say;
    case 'growth-chart':
      // with tabs, the first tab's frames (each tab builds its own when chosen)
      return growthFrames(diagram, 0).map((f) => f.say);
    case 'order-ladder':
      return ladderFrames(diagram);
    case 'term-share':
      return termShareFrames(diagram);
    case 'space-tally':
      return spaceFrames(diagram);
    case 'tle-check':
      return tleFrames(diagram);
    default:
      return null;
  }
}

/** Number of frames of an animated diagram (null = not animated). */
export function frameCount(diagram: Diagram, step: Pick<Step, 'code'>): number | null {
  return baseNarration(diagram, step)?.length ?? null;
}

/**
 * What the narration box says on each frame: the override (if any) or the computed / data text,
 * with `animation.intro` opening frame 1 (as its own first line). null = not animated.
 */
export function narrationFrames(diagram: Diagram, step: Pick<Step, 'code'>): string[] | null {
  const base = baseNarration(diagram, step);
  if (base === null) return null;
  const texts = 'narration' in diagram && diagram.narration ? [...diagram.narration] : base;
  const intro = 'animation' in diagram ? diagram.animation?.intro : undefined;
  if (intro && texts.length > 0) texts[0] = texts[0] ? `${intro}\n${texts[0]}` : intro;
  return texts;
}
