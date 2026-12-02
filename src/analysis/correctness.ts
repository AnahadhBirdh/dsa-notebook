// "Correctness check first" (docs/COMPLEXITY.md, "What it should be"): before praising speed, run the
// student's code and the reference (the notes' code, or problem.reference) on the same inputs:
//   problem.tests + problem.edgeCases + the smallest N, perfect squares, powers of two + 50 generated
//   inputs within problem.constraints (a fixed seed, so the same code always gets the same verdict).
// Both answers are compared: the return value AND what was printed.

import { defaultArg, defaultEntry, run } from '../playground/interpreter';
import { parseProgram } from '../playground/parser';
import type { ArgValue, Problem } from '../types/lesson';

export const RUN_CAP = 200_000; // counted steps per run: keeps the whole check quick
export const GENERATED = 50;

export type Correctness =
  | { kind: 'same'; tests: number; skipped: number }
  | { kind: 'different'; tests: number; args: Record<string, string>; yours: string; expected: string }
  | { kind: 'skipped'; reason: string };

/** The answer a run gives: its return value and its output. */
function answer(code: string, entry: string | null, args: Record<string, string>): { text: string } | { error: string } | { tooBig: true } {
  const r = run(code, { entry: entry ?? undefined, args, maxWork: RUN_CAP });
  if (r.error?.kind === 'limit') return { tooBig: true };
  if (r.error) return { error: r.error.message };
  const out = r.output.trimEnd();
  return { text: [r.returnValue !== null ? `returns ${r.returnValue}` : '', out ? `prints ${JSON.stringify(out.length > 200 ? `${out.slice(0, 200)}…` : out)}` : ''].filter(Boolean).join(', ') || 'nothing' };
}

/** A small, fixed random sequence (the same every time). */
function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

export function checkCorrectness(student: string, studentEntry: string | null, reference: string, problem: Problem | undefined): Correctness {
  let refEntry: string | null;
  let params: string[];
  try {
    const refProgram = parseProgram(reference);
    refEntry = defaultEntry(refProgram);
    const fn = refProgram.functions.find((f) => f.name === refEntry);
    params = (fn?.params ?? []).filter((p) => p.type === 'int' || p.type === 'll').map((p) => p.name);
    const studentProgram = parseProgram(student);
    const mine = studentProgram.functions.find((f) => f.name === (studentEntry ?? defaultEntry(studentProgram)));
    const missing = params.filter((p) => !mine?.params.some((q) => q.name === p));
    if (missing.length) return { kind: 'skipped', reason: `your function needs the parameter ${missing.join(', ')} to be compared with the notes' code` };
  } catch {
    return { kind: 'skipped', reason: 'the code has an error, so the answers could not be compared' };
  }
  if (params.length === 0) return { kind: 'skipped', reason: 'the notes\' code has no whole-number input to try' };

  const ranges = Object.fromEntries(params.map((p) => [p, problem?.constraints?.[p] ?? [1, 1000]])) as Record<string, [number, number]>;
  const inputs: { args: Record<string, string>; expect?: ArgValue }[] = [];
  const add = (args: Record<string, ArgValue>, expect?: ArgValue) => {
    const full = Object.fromEntries(params.map((p) => [p, String(args[p] ?? defaultArg(p))]));
    if (!inputs.some((x) => JSON.stringify(x.args) === JSON.stringify(full))) inputs.push({ args: full, expect });
  };
  for (const t of problem?.tests ?? []) add(t.args, t.expect);
  for (const e of problem?.edgeCases ?? []) add(e);
  const main = params[0] as string;
  const [lo, hi] = ranges[main] as [number, number];
  const inRange = (n: number) => n >= lo && n <= hi;
  // the smallest size, perfect squares, powers of two
  for (const n of [lo, lo + 1, 4, 9, 16, 25, 36, 49, 100, 1024, 2, 8, 64, 128]) if (inRange(n)) add({ [main]: n });
  // 50 generated inputs, spread evenly on a log scale (small and big values both get tried)
  const rnd = random(20240917);
  const top = Math.min(hi, 1_000_000);
  for (let k = 0; k < GENERATED; k++) {
    const args: Record<string, ArgValue> = {};
    for (const p of params) {
      const [a, b] = ranges[p] as [number, number];
      const high = Math.max(a, Math.min(b, top));
      args[p] = Math.round(Math.exp(Math.log(Math.max(1, a)) + rnd() * (Math.log(Math.max(1, high)) - Math.log(Math.max(1, a)))));
    }
    add(args);
  }

  let tests = 0;
  let skipped = 0;
  for (const input of inputs) {
    const ref = input.expect !== undefined ? { text: `returns ${input.expect}` } : answer(reference, refEntry, input.args);
    if ('tooBig' in ref || 'error' in ref) {
      skipped++;
      continue;
    }
    const yours = answer(student, studentEntry, input.args);
    if ('tooBig' in yours) {
      skipped++;
      continue;
    }
    tests++;
    const mine = 'error' in yours ? `stops with an error: ${yours.error}` : yours.text;
    if (mine !== ref.text) return { kind: 'different', tests, args: input.args, yours: mine, expected: ref.text };
  }
  if (tests === 0) return { kind: 'skipped', reason: 'every test input was too big to run quickly' };
  return { kind: 'same', tests, skipped };
}
