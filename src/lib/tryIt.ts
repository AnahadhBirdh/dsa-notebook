// "Play with the numbers" for every lesson step that has code (mentor feedback, Dec 2026).
// Works out, for ANY step, what the student can change, and builds a re-runnable copy of the step:
//
//   inputs  N / M (loop-run), the run's numeric args (code-run), the program's typed input (stdin),
//           the sample n of factor-scan / factor-pairs / space-tally / pair-sum.
//           An input is "used" only if changing it changes the work or the answer: the step is run
//           with the notes' value and with other values, and the results are compared. Nothing is
//           hard-coded per step.
//   limits  the numbers written in the loops' headers (i = 3, i <= 50, j <= 3 …). Changing one
//           edits a COPY of the code (and the diagram), never the notes.
//
// measure() gives the count the step's counters show (iterations, bytes or terms) from the same
// simulators the animations use, so the panel and the animation always agree.
import { langOfTag } from '../lang';
import { run } from '../playground/interpreter';
import type { ArgValue, CodeRunDiagram, Loop, LoopRunDiagram, Step } from '../types/lesson';
import { argStrings, usesRunAs } from './codeRun';
import { bruteScan, pairsScan } from './factors';
import { simulateLoops } from './loops';
import { evaluate } from './mathExpr';

export interface InputKnob {
  kind: 'input';
  id: string;
  name: string;
  value: number;
  min: number;
  max: number;
  /** False when no value changes the work or the answer. */
  used: boolean;
  /** Big "number" inputs (like 6432) get a typed field, not − / +. */
  typed: boolean;
}

export interface LimitKnob {
  kind: 'limit';
  id: string;
  /** The text around the number, e.g. ["i <= ", ""] for `i <= 4`. */
  before: string;
  after: string;
  value: number;
  min: number;
  max: number;
  /** 1-based line of the step's code. */
  line: number;
}

export type Knob = InputKnob | LimitKnob;
export type KnobValues = Record<string, number>;

export interface Measure {
  count: number | null;
  unit: 'iterations' | 'bytes' | 'terms';
  /** What the code returns / prints, when there is one. */
  result?: string;
  message?: string;
  /** Everything the run printed or returned (to tell whether an input changes the answer). */
  output?: string;
}

/** Above this the animation would be a blur (and slow to build): the control stops there. */
export const MAX_COUNT = 200;

// ---------------------------------------------------------------- loop headers in code

interface Literal { start: number; end: number; value: number; before: string; after: string; line: number; varName: string | null; role: 'start' | 'bound' }

function lineOf(code: string, at: number): number {
  let n = 1;
  for (let i = 0; i < at; i++) if (code[i] === '\n') n++;
  return n;
}

/** The (…) after `for` / `while` starting at `open`, as [from, to) of the inside. */
function parenSpan(code: string, open: number): [number, number] | null {
  let depth = 0;
  for (let i = open; i < code.length; i++) {
    if (code[i] === '(') depth++;
    else if (code[i] === ')' && --depth === 0) return [open + 1, i];
  }
  return null;
}

/** Numbers written in loop headers: starts (`int i = 3`) and limits (`i <= 50`, `50 >= i`). */
export function loopLiterals(code: string): Literal[] {
  const out: Literal[] = [];
  const head = /\b(for|while)\s*\(/g;
  for (let m = head.exec(code); m; m = head.exec(code)) {
    const span = parenSpan(code, m.index + m[0].length - 1);
    if (!span) continue;
    const [from, to] = span;
    const inside = code.slice(from, to);
    const parts = m[1] === 'for' ? inside.split(';') : [inside];
    let offset = from;
    parts.forEach((part, k) => {
      const role = m![1] === 'for' && k === 0 ? 'start' : m![1] === 'for' && k === 2 ? null : 'bound';
      if (role) {
        for (const piece of role === 'start' ? part.split(',') : part.split(/&&|\|\|/)) {
          const at = offset + part.indexOf(piece);
          const num = /(?<![\w.])(\d+)(?![\w.])/g;
          for (let n = num.exec(piece); n; n = num.exec(piece)) {
            const value = Number(n[1]);
            const text = piece.trim();
            const v = (role === 'start' ? /^(?:int\s+|long\s+long\s+|long\s+)?([A-Za-z_]\w*)\s*=/.exec(text) : /([A-Za-z_]\w*)\s*(?:<=|<|>=|>|!=)/.exec(text) ?? /(?:<=|<|>=|>)\s*([A-Za-z_]\w*)/.exec(text))?.[1] ?? null;
            // a comparison with 0 is how a loop stops (N > 0, i != 0): not a limit to play with
            if (role === 'bound' && value === 0) continue;
            // only simple header numbers: `i <= 4`, `i = 3`, not `i * i <= N` or `N % 10`
            // and only for a loop that counts UP to it (`i <= 4`); `i > 1` in a shrinking loop is where it stops
            if (role === 'bound' && !/^[A-Za-z_]\w*\s*(?:<=|<)\s*\d+$|^\d+\s*(?:>=|>)\s*[A-Za-z_]\w*$/.test(text)) continue;
            if (role === 'start' && !/^(?:int\s+|long\s+long\s+|long\s+)?[A-Za-z_]\w*\s*=\s*\d+$/.test(text)) continue;
            // starting at 0 or 1 is the usual way to count; any other start is worth playing with
            if (role === 'start' && value <= 1) continue;
            const s = at + n.index;
            const lead = piece.slice(0, n.index).trimStart();
            out.push({ start: s, end: s + n[1]!.length, value, before: lead, after: piece.slice(n.index + n[1]!.length).trimEnd(), line: lineOf(code, s), varName: v, role });
          }
        }
      }
      offset += part.length + 1;
    });
  }
  return out;
}

function replaceAt(code: string, edits: { start: number; end: number; text: string }[]): string {
  let out = code;
  for (const e of [...edits].sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return out;
}

// ---------------------------------------------------------------- measuring a step

function runCode(step: Step, d: CodeRunDiagram, args: CodeRunDiagram['args'], stdin: string | undefined) {
  const source = step.code?.content ?? '';
  const options = { entry: d.entry, args: argStrings(args), stdin, lang: langOfTag(step.code?.language), maxWork: 20000, runawayAt: 20000 };
  const notes = run(source, options);
  return d.runAs && usesRunAs(d, notes) ? run(d.runAs, options) : notes;
}

const measureCache = new WeakMap<Step, Measure>();

export function measure(step: Step): Measure {
  let known = measureCache.get(step);
  if (!known) measureCache.set(step, (known = measureNow(step)));
  return known;
}

function measureNow(step: Step): Measure {
  const d = step.diagram;
  switch (d.type) {
    case 'loop-run': {
      try {
        const r = simulateLoops(d);
        if (r.infinite) return { count: null, unit: 'iterations', message: 'never stops (infinite loop)' };
        if (r.tooLong) return { count: null, unit: 'iterations', message: 'too many iterations to animate' };
        return { count: [...r.counts, ...r.innerTotals].reduce((a, b) => a + b, 0), unit: 'iterations' };
      } catch {
        return { count: null, unit: 'iterations', message: 'can’t run with this value' };
      }
    }
    case 'factor-scan': case 'factor-pairs': {
      const r = d.type === 'factor-pairs' || d.mode === 'pairs' ? pairsScan(d.n) : bruteScan(d.n);
      return { count: r.iterations, unit: 'iterations', result: `${r.c} factors` };
    }
    case 'pair-sum':
      return typeof d.n === 'number' ? { count: d.n, unit: 'terms', result: `sum = ${(d.n * (d.n + 1)) / 2}` } : { count: null, unit: 'terms' };
    case 'space-tally':
      return { count: d.items.filter((item) => item.kind === 'aux').reduce((sum, item) => sum + evaluate(item.bytes, d.n), 0), unit: 'bytes' };
    case 'code-run': {
      const args = d.args ?? d.scenarios?.[0]?.args;
      const r = runCode(step, d, args, d.stdin);
      if (r.error) return { count: null, unit: 'iterations', message: r.error.kind === 'runaway' || r.error.kind === 'limit' ? 'too much work to animate (or it never stops)' : r.error.message };
      const printed = r.output.trim().replace(/\s+/g, ' ');
      const result = r.returnValue !== null ? `returns ${r.returnValue}` : printed ? `prints ${printed}` : undefined;
      return { count: r.loops.reduce((sum, loop) => sum + loop.total, 0), unit: 'iterations', result: result && result.length <= 40 ? result : undefined, output: `${r.returnValue ?? ''}|${r.output}` };
    }
  }
  return { count: null, unit: 'iterations' };
}

const same = (a: Measure, b: Measure) => a.count === b.count && a.result === b.result && a.message === b.message && a.output === b.output;
const fits = (m: Measure) => m.count !== null && m.count <= MAX_COUNT;

// ---------------------------------------------------------------- what can be changed

function loopList(loops: Loop[]): Loop[] {
  return loops.flatMap((l) => [l, ...(l.body ? loopList([l.body]) : [])]);
}

function inputsOf(step: Step): { id: string; name: string; value: number }[] {
  const d = step.diagram;
  const code = step.code?.content ?? '';
  switch (d.type) {
    case 'loop-run': {
      const out = [];
      if (/\bN\b/.test(code) || loopList(d.loops).some((l) => l.start === 'N' || l.bound === 'N')) out.push({ id: 'N', name: 'N', value: d.n });
      if (d.m !== undefined) out.push({ id: 'M', name: 'M', value: d.m });
      return out;
    }
    case 'factor-scan': case 'factor-pairs': case 'space-tally':
      return [{ id: 'N', name: 'N', value: d.n }];
    case 'pair-sum':
      return typeof d.n === 'number' ? [{ id: 'N', name: 'N', value: d.n }] : [];
    case 'code-run': {
      const args = d.args ?? d.scenarios?.[0]?.args ?? {};
      const out = Object.entries(args).flatMap(([name, v]) => (typeof v === 'number' && name !== 'k' ? [{ id: `arg:${name}`, name, value: v }] : []));
      const tokens = d.stdin?.trim() ? d.stdin.trim().split(/\s+/) : [];
      const names = stdinNames(code);
      tokens.forEach((t, i) => { if (/^-?\d+$/.test(t)) out.push({ id: `in:${i}`, name: names[i] ?? `input ${i + 1}`, value: Number(t) }); });
      return out;
    }
  }
  return [];
}

/** The variables a program reads, in order: `cin >> a >> b;` / `scanf("%d %d", &a, &b);`. */
function stdinNames(code: string): string[] {
  const names: string[] = [];
  for (const m of code.matchAll(/cin\s*((?:>>\s*[A-Za-z_]\w*\s*)+)/g)) names.push(...[...m[1]!.matchAll(/>>\s*([A-Za-z_]\w*)/g)].map((x) => x[1]!));
  for (const m of code.matchAll(/scanf\s*\(\s*"[^"]*"\s*,([^)]*)\)/g)) names.push(...m[1]!.split(',').map((x) => x.replace(/[&\s]/g, '')).filter(Boolean));
  return names;
}

/** For a loop-run step: which loop field each code literal belongs to. */
function loopRunLiterals(step: Step & { diagram: LoopRunDiagram }): (Literal & { loop: Loop })[] {
  const code = step.code?.content ?? '';
  const literals = loopLiterals(code);
  const out: (Literal & { loop: Loop })[] = [];
  for (const loop of loopList(step.diagram.loops)) {
    for (const role of ['start', 'bound'] as const) {
      if (typeof loop[role] !== 'number') continue;
      const lit = literals.find((l) => l.varName === loop.var && l.role === role && l.value === loop[role] && !out.some((o) => o.start === l.start));
      if (lit) out.push({ ...lit, loop });
    }
  }
  return out;
}

function literalsFor(step: Step): Literal[] {
  const d = step.diagram;
  if (!step.code) return [];
  if (d.type === 'loop-run') return loopRunLiterals(step as Step & { diagram: LoopRunDiagram });
  if (d.type !== 'code-run') return [];
  const lits = loopLiterals(step.code.content);
  // with a runnable version, a number is offered only if the same header text is in it too
  if (!d.runAs) return lits;
  return lits.filter((l) => d.runAs!.includes(step.code!.content.slice(l.start - l.before.length, l.end + l.after.length).trim()));
}

const limitId = (l: Literal) => `lim:${l.start}`;

const knobCache = new WeakMap<Step, Knob[]>();

/** Everything the student can change on this step (empty: nothing in this step changes the work). */
export function knobsOf(step: Step): Knob[] {
  let known = knobCache.get(step);
  if (!known) knobCache.set(step, (known = findKnobs(step)));
  return known;
}

function findKnobs(step: Step): Knob[] {
  const base = measure(step);
  if (base.count === null && !base.message) return [];
  const knobs: Knob[] = [];
  for (const input of inputsOf(step)) {
    const typed = input.value >= 100;
    const alternatives = typed ? [input.value * 10 + 3, Math.floor(input.value / 10) || 7, input.value + 1] : [input.value + 1, input.value + 2, Math.max(1, input.value - 1), input.value * 2 + 1];
    const used = alternatives.some((v) => v !== input.value && !same(measure(apply(step, { [input.id]: v }, [])), base));
    const max = typed ? typedMax(step, input.id, input.value) : rangeMax(step, input.id, input.value);
    knobs.push({ kind: 'input', id: input.id, name: input.name, value: input.value, min: input.value === 0 ? 0 : 1, max, used, typed });
  }
  for (const lit of literalsFor(step)) {
    const id = limitId(lit);
    knobs.push({ kind: 'limit', id, before: lit.before, after: lit.after, value: lit.value, min: 0, max: rangeMax(step, id, lit.value), line: lit.line });
  }
  return knobs;
}

/** Typed numbers (like 6432): the biggest of 10^k − 1 … 1 000 000 000 that still animates. */
function typedMax(step: Step, id: string, value: number): number {
  let best = value;
  for (const v of [99, 999, 9999, 99999, 999999, 9999999, 99999999, 999999999, 1_000_000_000]) {
    if (v <= best) continue;
    if (!fits(measure(apply(step, { [id]: v }, [])))) break;
    best = v;
  }
  return best;
}

/** The biggest value (up to 4× the notes', at least 12) that still animates. */
function rangeMax(step: Step, id: string, value: number): number {
  const top = Math.min(Math.max(value * 2, 12), 2000);
  let best = value;
  for (let v = value + 1; v <= top; v += Math.max(1, Math.round(value / 4))) {
    if (!fits(measure(apply(step, { [id]: v }, [])))) break;
    best = v;
  }
  return best;
}

// ---------------------------------------------------------------- building the changed copy

function regrow(arr: number[], n: number): number[] {
  return Array.from({ length: n }, (_, i) => arr[i % arr.length] ?? i + 1);
}

/** A copy of the step with the chosen values (inputs and limits); `knobs` describe the limits. */
export function apply(step: Step, values: KnobValues, knobs: Knob[] = knobsOf(step)): Step {
  const d = step.diagram;
  const code = step.code?.content ?? '';
  const lits = Object.keys(values).some((k) => k.startsWith('lim:')) ? literalsFor(step) : [];
  const edits = lits.flatMap((l) => (values[limitId(l)] !== undefined && values[limitId(l)] !== l.value ? [{ start: l.start, end: l.end, text: String(values[limitId(l)]) }] : []));
  const newCode = edits.length ? replaceAt(code, edits) : code;
  const stepCode = step.code && edits.length ? { ...step.code, content: newCode } : step.code;
  void knobs;
  switch (d.type) {
    case 'loop-run': {
      const map = new Map<Loop, { start?: number; bound?: number }>();
      for (const l of lits as (Literal & { loop: Loop })[]) {
        const v = values[limitId(l)];
        if (v === undefined || !l.loop) continue;
        map.set(l.loop, { ...map.get(l.loop), [l.role]: v });
      }
      const copy = (loop: Loop): Loop => ({ ...loop, ...map.get(loop), body: loop.body ? copy(loop.body) : undefined });
      const diagram: LoopRunDiagram = { ...d, n: values.N ?? d.n, m: values.M ?? d.m, loops: d.loops.map(copy), summary: undefined };
      return { ...step, code: stepCode, diagram };
    }
    case 'factor-scan': case 'factor-pairs': case 'space-tally':
      return { ...step, diagram: { ...d, n: values.N ?? d.n } as typeof d };
    case 'pair-sum':
      return { ...step, diagram: { ...d, n: values.N ?? d.n } };
    case 'code-run': {
      const resize = (args: Record<string, ArgValue> | undefined) => {
        if (!args) return args;
        const out: Record<string, ArgValue> = { ...args };
        for (const [k, v] of Object.entries(values)) if (k.startsWith('arg:')) out[k.slice(4)] = v;
        const n = values['arg:N'];
        if (n !== undefined) for (const [k, v] of Object.entries(args)) if (Array.isArray(v) && !v.some(Array.isArray) && v.length === args.N) out[k] = regrow(v as number[], n);
        return out;
      };
      const tokens = d.stdin?.trim() ? d.stdin.trim().split(/\s+/) : [];
      const stdin = tokens.length ? tokens.map((t, i) => (values[`in:${i}`] !== undefined ? String(values[`in:${i}`]) : t)).join(' ') : d.stdin;
      const runAs = d.runAs && edits.length ? applyToRunAs(d.runAs, code, lits, values) : d.runAs;
      // tabs ("N = 6432", "N = 0") become one run with the chosen values
      const argsChanged = Object.keys(values).some((k) => k.startsWith('arg:'));
      const one = argsChanged && d.scenarios?.length ? resize(d.scenarios[0]!.args) : undefined;
      const diagram: CodeRunDiagram = {
        ...d, args: one ?? resize(d.args), stdin, runAs,
        scenarios: one ? undefined : d.scenarios,
        expectReturn: undefined, expectOutput: undefined, summary: undefined,
      };
      return { ...step, code: stepCode, diagram };
    }
  }
  return step;
}

/** The same header edits in the runnable version (matched by the header text). */
function applyToRunAs(runAs: string, code: string, lits: Literal[], values: KnobValues): string {
  let out = runAs;
  for (const l of lits) {
    const v = values[limitId(l)];
    if (v === undefined || v === l.value) continue;
    const from = code.slice(l.start - l.before.length, l.end + l.after.length).trim();
    out = out.replace(from, `${l.before}${v}${l.after}`.trim());
  }
  return out;
}

/** "What if it used N?": the first fixed limit becomes N (loop-run steps whose N is unused). */
export function withN(step: Step, knobs: Knob[]): { step: Step; n: number } | null {
  const d = step.diagram;
  const input = knobs.find((k): k is InputKnob => k.kind === 'input' && k.id === 'N');
  if (d.type !== 'loop-run' || !input || input.used || !step.code) return null;
  const lit = (literalsFor(step) as (Literal & { loop: Loop })[]).find((l) => l.role === 'bound');
  if (!lit) return null;
  const set = (loop: Loop): Loop => (loop === lit.loop ? { ...loop, bound: 'N' } : { ...loop, body: loop.body ? set(loop.body) : undefined });
  const n = lit.value;
  const code = replaceAt(step.code.content, [{ start: lit.start, end: lit.end, text: 'N' }]);
  return { n, step: { ...step, code: { ...step.code, content: code }, diagram: { ...d, n, loops: d.loops.map(set), summary: undefined } } };
}
