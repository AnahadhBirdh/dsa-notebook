// The code judge (docs/PRACTICE.md "Code questions: editor and judge"). Pure: the Web Worker runs it
// (so an endless loop can't freeze the page) and the tests call it directly. Checks, in order:
//   1. Compile          a syntax / name / type error            → Compile error (line and column)
//   2. Tests            `tests`, then `randomTests` random inputs inside `constraints` (arrays from
//                       `inputs` generators, at most 1,000 values), compared with the reference
//                       → Wrong answer (input, expected, yours; an int overflow note when it overflowed)
//   3. Runtime          out of range, unset element, ÷ 0, recursion → Runtime error
//   4. Time             the analyzer's time complexity at the LARGEST constraint, with the Class 6
//                       rule (10⁸ iterations per second, 1 sec): over 2×10⁸ → Time Limit Exceeded.
//                       Not determinable → Accepted, "Couldn't check speed".
//   5. Accepted ✓, or "Accepted, can be faster" when slower than the target (and not TLE).
// A test that would take too long here (a slow solution at a huge N) is not compared: the time
// check decides about speed.

import { analyzeSource } from '../../analysis/analyze';
import { parseSource } from '../../lang';
import { cxEqual, cxLeq, evalCx, formatCx, minParts, parseCx, renameVars, vars, type Cx } from '../../analysis/cx';
import { letterOf, sizeLetter } from '../../analysis/measure';
import { run, type ArgInput, type RunResult } from '../../playground/interpreter';
import type { CodeSpec, PracticeValue } from '../../types/practice';
import { iterationsText, PER_SECOND, timeText } from '../space';
import { valueText } from './check';

export const TLE_ITERATIONS = 2e8;
const MAX_ARRAY = 1000;
const WORK_PER_TEST = 1_000_000;
const BIG_VALUE = 1_000_000_000;

export type Verdict =
  | { kind: 'compile'; message: string }
  | { kind: 'wrong'; test: number; input: Record<string, string>; expected: string; yours: string; overflow: string | null }
  | { kind: 'runtime'; test: number; input: Record<string, string>; message: string }
  | { kind: 'tle'; yours: string; target: string; at: string; iterations: string; time: string }
  | { kind: 'accepted'; yours: { time: string | null; space: string | null }; target: { time: string; space: string }; slower: boolean; speedUnknown: boolean };

export interface Judgement {
  verdict: Verdict;
  /** Tests compared (given + random). */
  passed: number;
  total: number;
}

/** A small fixed random sequence (the same every time, so a verdict never flickers). */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const seedOf = (text: string) => [...text].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

/** The answer a run gives: its return value and what it printed. */
function answerOf(r: RunResult): string {
  const out = r.output.trimEnd();
  return [r.returnValue !== null ? `returns ${r.returnValue}` : '', out ? `prints ${JSON.stringify(out.length > 200 ? `${out.slice(0, 200)}…` : out)}` : ''].filter(Boolean).join(', ') || 'nothing';
}

const showInput = (args: Record<string, PracticeValue>) =>
  Object.fromEntries(Object.entries(args).map(([k, v]) => [k, Array.isArray(v) ? (v.length > 12 ? `[${(v as number[]).slice(0, 12).join(', ')}, …] (${v.length} values)` : `[${v.join(', ')}]`) : valueText(v)]));

const runOnce = (code: string, spec: CodeSpec, args: Record<string, PracticeValue>) =>
  run(code, { entry: spec.entry, args: args as Record<string, ArgInput>, maxWork: WORK_PER_TEST, runawayAt: Number.MAX_SAFE_INTEGER, lang: spec.lang ?? 'cpp' });

/** Random inputs inside the constraints (and the `inputs` generators for arrays and keys). */
export function randomInputs(spec: CodeSpec, count: number, seed: number): Record<string, PracticeValue>[] {
  const rand = rng(seed);
  const arrays = spec.params.filter((p) => p.type.includes('['));
  const scalars = spec.params.filter((p) => !p.type.includes('['));
  const lengthParam = scalars.find((p) => p.name === 'N' || p.name === 'n')?.name ?? null;
  const out: Record<string, PracticeValue>[] = [];
  for (let k = 0; k < count; k++) {
    const args: Record<string, PracticeValue> = {};
    for (const p of scalars) {
      if (spec.inputs?.[p.name]) continue; // a data value (a key), after the arrays
      const [lo, hi0] = spec.constraints[p.name] ?? [0, 100];
      const hi = arrays.length && p.name === lengthParam ? Math.min(hi0, MAX_ARRAY) : hi0;
      // spread on a log scale: small and big values both get tried; the first few are tiny
      const t = rand();
      const v = k < 4 ? lo + k : Math.round(Math.exp(Math.log(Math.max(1, lo)) + t * (Math.log(Math.max(1, hi)) - Math.log(Math.max(1, lo)))));
      args[p.name] = Math.min(hi, Math.max(lo, v));
    }
    const n = lengthParam ? Number(args[lengthParam]) : 10;
    for (const p of arrays) {
      const gens = spec.inputs?.[p.name] ?? ['random'];
      const gen = gens[k % gens.length] as string;
      const values = Array.from({ length: n }, (_, j) => (gen === 'max' ? BIG_VALUE : gen === 'sorted' ? j + 1 : gen === 'reverse' ? n - j : gen === 'equal' ? 7 : 1 + Math.floor(rand() * 1000)));
      args[p.name] = values;
    }
    for (const p of scalars) {
      const gens = spec.inputs?.[p.name];
      if (!gens) continue;
      const gen = gens[k % gens.length] as string;
      const arr = arrays[0] ? (args[arrays[0].name] as number[]) : [];
      args[p.name] = gen === 'missing' || arr.length === 0 ? 0 : (arr[Math.floor(rand() * arr.length)] as number);
    }
    out.push(args);
  }
  return out;
}

/** The sizes at the largest constraint, by letter (N = 10⁹). */
function largest(spec: CodeSpec, letter: (name: string) => string = sizeLetter): Record<string, number> {
  return Object.fromEntries(Object.entries(spec.constraints).map(([name, [, hi]]) => [letter(name), hi]));
}

/** "N = 10⁹" (the sizes the complexity uses, at their largest). */
function atText(cx: Cx, sizes: Record<string, number>): string {
  const letters = [...new Set(cx.flatMap(vars).flatMap((v) => minParts(v) ?? [v]))];
  const shown = letters.length ? letters : Object.keys(sizes);
  return shown.map((l) => `${l} = ${iterationsText(sizes[l] ?? 0)}`).join(', ');
}

export function judge(student: string, spec: CodeSpec): Judgement {
  // 1. compile: the first run reports syntax / name / type errors before running anything
  const tests = [...spec.tests.map((t) => ({ args: t.args, expect: valueText(t.expect) as string | null })), ...randomInputs(spec, spec.randomTests ?? 30, seedOf(spec.reference)).map((args) => ({ args, expect: null as string | null }))];
  const total = tests.length;
  let passed = 0;
  let firstRuntime: Extract<Verdict, { kind: 'runtime' }> | null = null;
  for (let k = 0; k < tests.length; k++) {
    const t = tests[k] as (typeof tests)[number];
    const mine = runOnce(student, spec, t.args);
    if (mine.error && ['syntax', 'name', 'type', 'unsupported'].includes(mine.error.kind)) return { verdict: { kind: 'compile', message: mine.error.message }, passed: 0, total };
    if (mine.error && (mine.error.kind === 'limit' || mine.error.kind === 'runaway')) continue; // too slow here: the time check decides
    if (mine.error) {
      firstRuntime ??= { kind: 'runtime', test: k + 1, input: showInput(t.args), message: mine.error.message };
      continue;
    }
    let expected = t.expect !== null ? `returns ${t.expect}` : null;
    if (expected === null) {
      const ref = runOnce(spec.reference, spec, t.args);
      if (ref.error) continue; // the reference can't run this one quickly: skip
      expected = answerOf(ref);
    }
    const yours = answerOf(mine);
    // a given test only states the return value
    const same = t.expect !== null ? mine.returnValue === t.expect : yours === expected;
    if (!same) {
      const overflow = mine.warnings.find((w) => /overflow/.test(w)) ?? null;
      return { verdict: { kind: 'wrong', test: k + 1, input: showInput(t.args), expected: expected, yours: t.expect !== null ? `returns ${mine.returnValue ?? 'nothing'}` : yours, overflow }, passed, total };
    }
    passed++;
  }
  if (firstRuntime) return { verdict: firstRuntime, passed, total };

  // 4. time: the student's complexity at the largest constraint
  const written = parseCx(spec.target.time);
  const a = analyzeSource(student, spec.entry, {}, spec.inputs ?? {}, spec.lang ?? 'cpp');
  const yours = a.time.cx;
  // the letters the analyzer gave the sizes (by role: an array's length is N whatever its name)
  let letter = sizeLetter;
  try {
    const program = parseSource(student, spec.lang ?? 'cpp');
    letter = (name: string) => letterOf(program, spec.entry, name);
  } catch {
    // already reported as a compile error above
  }
  const sizes = largest(spec, letter);
  // the target is written with the parameters' names (O(min(a, b))): in the analyzer's letters
  const target = written ? renameVars(written, (v) => (spec.params.some((p) => p.name === v) ? letter(v) : v)) : null;
  if (yours && target) {
    const iterations = evalCx(yours, sizes);
    if (iterations > TLE_ITERATIONS) {
      return {
        verdict: { kind: 'tle', yours: formatCx(yours), target: spec.target.time, at: atText(yours, sizes), iterations: iterationsText(iterations), time: timeText(iterations / PER_SECOND) },
        passed,
        total,
      };
    }
  }
  const slower = Boolean(yours && target && !cxEqual(yours, target) && !cxLeq(yours, target));
  return {
    verdict: { kind: 'accepted', yours: { time: yours ? formatCx(yours) : null, space: a.space.cx ? formatCx(a.space.cx) : null }, target: spec.target, slower, speedUnknown: !yours },
    passed,
    total,
  };
}
