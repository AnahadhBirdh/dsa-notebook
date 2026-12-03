// "Correctness check first" (docs/COMPLEXITY.md, "What it should be"): before praising speed, run the
// student's code and the reference (the notes' code, or problem.reference) on the same inputs:
//   problem.tests + problem.edgeCases + the smallest N, perfect squares, powers of two + 50 generated
//   inputs within problem.constraints (a fixed seed, so the same code always gets the same verdict).
//   Arrays (v2): N values from problem.inputs' generators (taking turns); a data value such as a
//   search key: its generators too ("missing"), or else an element of the array half of the time.
// Both answers are compared: the return value AND what was printed.

import type { Param } from '../playground/ast';
import { defaultArg, defaultEntry, run, type ArgInput } from '../playground/interpreter';
import { generateArray, generateValue } from './measure';
import { parseSource, type LangId } from '../lang';
import type { ArgValue, Problem } from '../types/lesson';

export const RUN_CAP = 200_000; // counted steps per run: keeps the whole check quick
export const GENERATED = 50;

export type Correctness =
  | { kind: 'same'; tests: number; skipped: number }
  | { kind: 'different'; tests: number; args: Record<string, string>; yours: string; expected: string }
  | { kind: 'skipped'; reason: string };

/** The answer a run gives: its return value and its output. */
function answer(code: string, entry: string | null, args: Record<string, ArgInput>, lang: LangId = 'cpp'): { text: string } | { error: string } | { tooBig: true } {
  const r = run(code, { entry: entry ?? undefined, args, maxWork: RUN_CAP, lang });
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

export function checkCorrectness(student: string, studentEntry: string | null, reference: string, problem: Problem | undefined, lang: LangId = 'cpp', refLang: LangId = 'cpp'): Correctness {
  let refEntry: string | null;
  let params: string[];
  let refParams: Param[];
  const gens = problem?.inputs ?? {};
  try {
    const refProgram = parseSource(reference, refLang);
    refEntry = defaultEntry(refProgram);
    const fn = refProgram.functions.find((f) => f.name === refEntry);
    refParams = fn?.params ?? [];
    params = refParams.filter((p) => !p.dims && (p.type === 'int' || p.type === 'll') && !(p.name in gens)).map((p) => p.name);
    const studentProgram = parseSource(student, lang);
    const mine = studentProgram.functions.find((f) => f.name === (studentEntry ?? defaultEntry(studentProgram)));
    const missing = refParams.map((p) => p.name).filter((p) => !mine?.params.some((q) => q.name === p));
    if (missing.length) return { kind: 'skipped', reason: `your function needs the parameter ${missing.join(', ')} to be compared with the notes' code` };
  } catch {
    return { kind: 'skipped', reason: 'the code has an error, so the answers could not be compared' };
  }
  if (params.length === 0) return { kind: 'skipped', reason: 'the notes\' code has no whole-number input to try' };

  const ranges = Object.fromEntries(params.map((p) => [p, problem?.constraints?.[p] ?? [1, 1000]])) as Record<string, [number, number]>;
  const inputs: { args: Record<string, ArgInput>; expect?: ArgValue }[] = [];
  const arrays = refParams.filter((p) => p.dims);
  const data = refParams.filter((p) => !p.dims && p.name in gens);
  const lengthParam = params.find((p) => p === 'N' || p === 'n') ?? params[0] ?? null;
  let turn = 0;
  const add = (args: Record<string, ArgValue>, expect?: ArgValue) => {
    const full: Record<string, ArgInput> = Object.fromEntries(params.map((p) => [p, String(args[p] ?? defaultArg(p))]));
    const n = lengthParam ? Math.min(Number(full[lengthParam]), 100_000) : 10;
    const k = turn++;
    for (const p of arrays) {
      const given = args[p.name];
      if (given !== undefined) full[p.name] = given as ArgInput;
      else {
        const list = gens[p.name]?.length ? (gens[p.name] as string[]) : ['random'];
        const values = generateArray(list[k % list.length] as string, n).map((x) => (list[k % list.length] === 'random' ? ((x + k * 37) % 1000) + 1 : x));
        full[p.name] = p.dims?.length === 2 ? Array.from({ length: n }, () => values) : values;
      }
    }
    for (const p of data) {
      const given = args[p.name];
      if (given !== undefined) {
        full[p.name] = given as ArgInput;
        continue;
      }
      const list = gens[p.name] as string[];
      const gen = list[k % list.length] as string;
      const arr = arrays[0] ? (full[arrays[0].name] as number[]) : null;
      // half of the time a value that IS in the array (so "found" answers get compared too)
      full[p.name] = gen !== 'missing' && arr && arr.length && k % 2 === 0 && typeof arr[0] === 'number' ? (arr[k % arr.length] as number) : generateValue(gen, n + k);
    }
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
    const ref = input.expect !== undefined ? { text: `returns ${input.expect}` } : answer(reference, refEntry, input.args, refLang);
    if ('tooBig' in ref || 'error' in ref) {
      skipped++;
      continue;
    }
    const yours = answer(student, studentEntry, input.args, lang);
    if ('tooBig' in yours) {
      skipped++;
      continue;
    }
    tests++;
    const mine = 'error' in yours ? `stops with an error: ${yours.error}` : yours.text;
    if (mine !== ref.text) {
      const shown = Object.fromEntries(Object.entries(input.args).map(([k, v]) => [k, Array.isArray(v) ? JSON.stringify(v.length > 12 ? [...v.slice(0, 12), '…'] : v) : String(v)]));
      return { kind: 'different', tests, args: shown, yours: mine, expected: ref.text };
    }
  }
  if (tests === 0) return { kind: 'skipped', reason: 'every test input was too big to run quickly' };
  return { kind: 'same', tests, skipped };
}
