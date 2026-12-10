// "Change the numbers" for steps without code (ownNumbers.ts):
//   1. every recipe points at a real step without code, with the diagram type it rebuilds;
//   2. with the notes' own numbers, a rebuild gives back the notes' table / numbers;
//   3. for small, notes', large and random inputs the student's copy of the step is still a valid
//      lesson step (the same schema the lesson files must pass);
//   4. every number agrees with the same maths compiled with g++ (int / long long as in class).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Lesson, Step, TraceTableDiagram } from '../types/lesson';
import { validateLessonData } from './lessonSchema';
import { buildOwn, changeOne, digitRounds, factorial, factorsOf, gcd, notesValues, RECIPES, reverseNumber, type OwnValues, type Recipe } from './ownNumbers';

const raw: Record<string, unknown> = {};
const parsed: Record<string, Lesson> = {};
function lessonOf(id: string): Lesson {
  if (!parsed[id]) {
    raw[id] = JSON.parse(readFileSync(join(__dirname, '../lessons', `${id}.json`), 'utf8'));
    const r = validateLessonData(id, raw[id]);
    if (!r.ok) throw new Error(r.errors.join('\n'));
    parsed[id] = r.lesson;
  }
  return parsed[id] as Lesson;
}
function stepOf(key: string): Step {
  const [lessonId, stepId] = key.split('/') as [string, string];
  const step = lessonOf(lessonId).sections.flatMap((s) => s.steps).find((s) => s.id === stepId);
  if (!step) throw new Error(`no step ${key}`);
  return step;
}
/** The raw lesson file with one step's diagram swapped, through the lesson schema. */
function validWith(key: string, diagram: unknown): string[] {
  const [lessonId, stepId] = key.split('/') as [string, string];
  lessonOf(lessonId);
  // the lesson with only this step (whole lessons are slow to check hundreds of times)
  const copy = structuredClone(raw[lessonId]) as { sections: { steps: { id: string; diagram: unknown }[] }[] };
  const section = copy.sections.find((sec) => sec.steps.some((s) => s.id === stepId));
  if (!section) throw new Error(`no step ${key}`);
  section.steps = section.steps.filter((s) => s.id === stepId).map((s) => ({ ...s, diagram }));
  copy.sections = [section];
  const r = validateLessonData(lessonId, copy);
  return r.ok ? [] : r.errors;
}

/** Inputs to try: each at min, max, the notes' value and a few random values (seeded). */
function samples(r: Recipe): OwnValues[] {
  let seed = 7;
  const rand = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const out: OwnValues[] = [notesValues(r)];
  for (const input of r.inputs) {
    for (const v of [input.min, input.max, input.min + 1, Math.floor((input.min + input.max) / 2)]) out.push({ ...notesValues(r), [input.id]: v });
  }
  for (let k = 0; k < 25; k++) {
    out.push(Object.fromEntries(r.inputs.map((i) => {
      // mostly small numbers (the ones students try), sometimes anything in range
      const top = k % 3 === 0 ? i.max : Math.min(i.max, i.min + 60);
      return [i.id, i.min + Math.floor(rand() * (top - i.min + 1))];
    })));
  }
  // two-ended ranges: b close to a, as on the number line
  if (r.inputs.some((i) => i.id === 'a') && r.inputs.some((i) => i.id === 'b')) {
    for (const a of [0, 1, 3, 17, 250, 990]) for (const gap of [0, 1, 4, 8]) out.push({ a, b: a + gap });
  }
  return out;
}

describe('recipes point at real steps without code', () => {
  for (const [key, r] of Object.entries(RECIPES)) {
    it(key, () => {
      const step = stepOf(key);
      expect(step.code).toBeUndefined();
      const notes = buildOwn(r, step, {});
      expect('step' in notes ? notes.step.diagram.type : notes.error).toBe(step.diagram.type);
      for (const i of r.inputs) expect(i.value).toBeGreaterThanOrEqual(i.min);
    });
  }
});

describe('with the notes\' numbers, a rebuild gives the notes\' values back', () => {
  const cells = (d: unknown) => (d as TraceTableDiagram).rows.map((row) => row.cells);
  it.each([
    'class-01/opt-5', 'class-06-5/ps-approach', 'class-08/prim-quiz', 'class-08/cd-dryrun', 'class-08/rev-dryrun',
  ])('%s: same table cells', (key) => {
    const r = RECIPES[key] as Recipe;
    const step = stepOf(key);
    const built = r.build(step.diagram, notesValues(r) as never);
    if ('error' in built) throw new Error(built.error);
    expect(cells(built.diagram)).toEqual(cells(step.diagram));
    const t = step.diagram as TraceTableDiagram;
    // ps-approach's footer is about N = 36 (another number): the student's table ends at their own answer
    if (t.footer && key !== 'class-06-5/ps-approach') expect((built.diagram as TraceTableDiagram).footer?.replace(/\s+/g, ' ')).toBe(t.footer.replace(/\s+/g, ' '));
  });
  it('class-01/opt-7: the notes\' rows, then the loop\'s break row', () => {
    const r = RECIPES['class-01/opt-7'] as Recipe;
    const step = stepOf('class-01/opt-7');
    const built = r.build(step.diagram, notesValues(r) as never) as { diagram: TraceTableDiagram };
    expect(built.diagram.rows.slice(0, -1).map((x) => x.cells)).toEqual(cells(step.diagram));
    expect(built.diagram.rows.at(-1)?.status).toBe('break');
    expect(built.diagram.fix).toBe((step.diagram as TraceTableDiagram).fix);
  });
  it.each(['class-00/gcd-2', 'class-00/gcd-3', 'class-00/gcd-4', 'class-00/gcd-5', 'class-00/gcd-6', 'class-00/gcd-7', 'class-00/primes-1'])('%s: same columns', (key) => {
    const r = RECIPES[key] as Recipe;
    const step = stepOf(key);
    const built = r.build(step.diagram, notesValues(r) as never) as { diagram: { columns: unknown[]; highlight?: number; result?: number } };
    const d = step.diagram as unknown as { columns: unknown[]; highlight?: number; result?: number };
    expect(built.diagram.columns).toEqual(d.columns);
    expect(built.diagram.highlight).toBe(d.highlight);
    expect(built.diagram.result).toBe(d.result);
  });
  it.each(['class-03/range-1', 'class-03/range-2'])('%s: same line, bracket and band', (key) => {
    const r = RECIPES[key] as Recipe;
    const step = stepOf(key);
    const built = r.build(step.diagram, notesValues(r) as never) as unknown as { diagram: Record<string, unknown> };
    const d = step.diagram as unknown as Record<string, unknown>;
    for (const f of ['items', 'bracket', 'highlightRange']) expect(built.diagram[f]).toEqual(d[f]);
  });
  it.each(['class-03/log-2', 'class-03/log-3'])('%s: the step is unchanged', (key) => {
    const r = RECIPES[key] as Recipe;
    const step = stepOf(key);
    const built = r.build(step.diagram, notesValues(r) as never) as { diagram: unknown };
    expect(built.diagram).toEqual(step.diagram);
  });
  it('tables of examples: the notes\' rows stay, the student\'s row is added on top', () => {
    for (const [key, r] of Object.entries(RECIPES)) {
      if (r.kind !== 'row') continue;
      const step = stepOf(key);
      const built = buildOwn(r, step, { [r.inputs[0]!.id]: r.inputs[0]!.value + 1 });
      if ('error' in built) throw new Error(`${key}: ${built.error}`);
      const rows = (built.step.diagram as TraceTableDiagram).rows;
      expect(rows[0]?.mine, key).toBe(true);
      expect(rows.slice(1), key).toEqual((step.diagram as TraceTableDiagram).rows);
      expect(rows[0]?.cells.length, key).toBe((step.diagram as TraceTableDiagram).columns.length);
    }
  });
});

describe('the student\'s copy is a valid step for every sampled input', { timeout: 30_000 }, () => {
  for (const [key, r] of Object.entries(RECIPES)) {
    it(key, () => {
      const step = stepOf(key);
      let built = 0;
      for (const v of samples(r)) {
        const own = buildOwn(r, step, v);
        if ('error' in own) continue; // e.g. b − a too wide, R > N: shown to the student instead
        built++;
        expect(validWith(key, own.step.diagram), `${key} ${JSON.stringify(v)}`).toEqual([]);
        expect(own.result).not.toMatch(/NaN|undefined|Infinity/);
        expect(JSON.stringify(own.step.diagram)).not.toMatch(/NaN|undefined|Infinity/);
      }
      expect(built).toBeGreaterThan(5);
    });
  }
  it('moving one end keeps the other sensible', () => {
    const range = RECIPES['class-03/range-1'] as Recipe;
    expect(changeOne(range, {}, 'a', 20)).toEqual({ a: 20, b: 24 });
    expect(changeOne(range, {}, 'b', 9)).toEqual({ b: 9 });
    expect(changeOne(RECIPES['class-03/range-2'] as Recipe, { b: 4 }, 'a', 50)).toEqual({ a: 50, b: 51 });
    expect(changeOne(RECIPES['class-06-5/ncr-def'] as Recipe, { R: 4 }, 'N', 3)).toEqual({ N: 3, R: 3 });
    expect(changeOne(range, { a: 5 }, 'a', 3)).toEqual({});
  });
  it('inputs out of range are refused with a message, never drawn', () => {
    const r = RECIPES['class-08/std-examples'] as Recipe;
    const own = buildOwn(r, stepOf('class-08/std-examples'), { N: 1_000_000_000 });
    expect(own).toEqual({ error: 'N = 1000000000 is too big to draw here (try up to 999999999).' });
    const ncr = buildOwn(RECIPES['class-06-5/ncr-def'] as Recipe, stepOf('class-06-5/ncr-def'), { N: 3, R: 5 });
    expect('error' in ncr && ncr.error).toMatch(/R = 5 is bigger than N = 3/);
  });
});

// ---------- the same maths, compiled with g++ ----------

const CPP = String.raw`
#include <iostream>
#include <string>
using namespace std;
int gcdOf(int a, int b) { return b == 0 ? a : gcdOf(b, a % b); }
int main() {
  string op;
  while (cin >> op) {
    if (op == "factors") { int n; cin >> n; int c = 0; for (int i = 1; i <= n; i++) if (n % i == 0) c++; cout << c << "\n"; }
    else if (op == "sqrtc") { // the notes' loop without the fix, and with it
      int N; cin >> N; int c = 0, f = 0, rounds = 0;
      for (int i = 1; i * i <= N; i++) { rounds++; if (N % i == 0) { c += 2; f += (i == N / i) ? 1 : 2; } }
      cout << c << " " << f << " " << rounds << "\n"; }
    else if (op == "gcd") { int a, b; cin >> a >> b; cout << gcdOf(a, b) << "\n"; }
    else if (op == "count") { int N; cin >> N; int c = 0; while (N > 0) { c++; N = N / 10; } cout << c << "\n"; }
    else if (op == "reverse") { int N; cin >> N; int r = 0; while (N > 0) { r = r * 10 + N % 10; N = N / 10; } cout << r << "\n"; }
    else if (op == "sts") { int N; cin >> N; while (N > 9) { int s = 0; while (N > 0) { s += N % 10; N /= 10; } N = s; } cout << N << "\n"; }
    else if (op == "fact") { int N; cin >> N; int f = 1; for (int i = 1; i <= N; i++) f = f * i; cout << f << "\n"; }
    else if (op == "ncr") { int N, R; cin >> N >> R; auto F = [](int n) { int f = 1; for (int i = 1; i <= n; i++) f *= i; return f; };
      cout << F(N) / (F(N - R) * F(R)) << "\n"; }
    else if (op == "square") { int N; cin >> N; int i = 1; while (i * i < N) i++; cout << (i * i == N ? "true" : "false") << " " << i << "\n"; }
    else if (op == "digits") { int N, d; cin >> N >> d; cout << N % 10 << " " << N / 10 << " " << N * 10 + d << "\n"; }
    else if (op == "log") { int b, t; cin >> b >> t; long long v = 1; int k = 0; while (v < t) { v *= b; k++; } cout << k << " " << (v == t) << "\n"; }
  }
}`;

function gpp(lines: string[]): string[] {
  const dir = mkdtempSync(join(tmpdir(), 'own-'));
  writeFileSync(join(dir, 'm.cpp'), CPP);
  execFileSync('g++', ['-std=c++17', '-O2', '-o', join(dir, 'm'), join(dir, 'm.cpp')]);
  return execFileSync(join(dir, 'm'), { input: lines.join('\n') + '\n' }).toString().trim().split('\n');
}
const hasGpp = (() => { try { execFileSync('g++', ['--version']); return true; } catch { return false; } })();

describe.runIf(hasGpp)('every number agrees with g++', { timeout: 60_000 }, () => {
  const ints = (lo: number, hi: number, n: number) => {
    const out = new Set<number>([lo, hi]);
    let seed = lo + hi + n;
    for (let tries = 0; out.size < Math.min(n, hi - lo + 1) && tries < n * 50; tries++) {
      seed = (seed * 48271) % 2147483647;
      out.add(lo + (seed % (hi - lo + 1)));
    }
    return [...out];
  };
  const result = (key: string, v: OwnValues) => {
    const own = buildOwn(RECIPES[key] as Recipe, stepOf(key), v);
    if ('error' in own) throw new Error(`${key} ${JSON.stringify(v)}: ${own.error}`);
    return own;
  };
  const rowCells = (key: string, v: OwnValues) => (result(key, v).step.diagram as TraceTableDiagram).rows;

  it('factors, √N loop (with and without the fix), gcd', () => {
    const ns = ints(1, 200, 120);
    const out = gpp([...ns.map((n) => `factors ${n}`), ...ns.map((n) => `sqrtc ${n}`)]);
    ns.forEach((n, k) => {
      expect(factorsOf(n).length).toBe(Number(out[k]));
      const [buggy, fixed, rounds] = (out[ns.length + k] as string).split(' ').map(Number);
      expect(result('class-01/opt-5', { N: n }).result).toBe(`return c → ${buggy}${fixed !== buggy ? ` (really ${fixed})` : ''}`);
      expect(result('class-01/opt-7', { N: n }).result).toBe(`${n} has ${fixed} factors`);
      // one table row per loop round, plus the break row
      expect(rowCells('class-01/opt-5', { N: n }).length).toBe((rounds as number) + 1);
    });
    const pairs = ints(1, 100, 40).flatMap((a) => ints(1, 100, 6).map((b) => [a, b] as const));
    const g = gpp(pairs.map(([a, b]) => `gcd ${a} ${b}`));
    pairs.forEach(([a, b], k) => {
      expect(gcd(a, b)).toBe(Number(g[k]));
      expect(result('class-00/gcd-3', { a, b }).result).toBe(`gcd(${a}, ${b}) = ${g[k]}`);
    });
  });

  it('digits: count, reverse, sum till one digit, % / and *10 + d', () => {
    const ns = [...ints(1, 99999999, 150), 1, 9, 10, 99, 100, 1200, 6432, 98897, 99993, 99999999];
    const out = gpp([...ns.map((n) => `count ${n}`), ...ns.map((n) => `reverse ${n}`), ...ns.map((n) => `sts ${n}`), ...ns.map((n) => `digits ${n} 7`)]);
    const L = ns.length;
    ns.forEach((n, k) => {
      expect(result('class-08/cd-dryrun', { N: n }).result).toBe(`count(${n}) = ${out[k]}`);
      expect(rowCells('class-08/cd-dryrun', { N: n }).length).toBe(Number(out[k]));
      expect(reverseNumber(n)).toBe(Number(out[L + k]));
      expect(result('class-08/rev-dryrun', { N: n }).result).toBe(`reverse(${n}) = ${out[L + k]}`);
      const single = digitRounds(n).at(-1) ?? n;
      expect(single).toBe(Number(out[2 * L + k]));
      expect(result('class-08/std-examples', { N: n }).result).toBe(`sumTillSingle(${n}) = ${out[2 * L + k]}`);
      const [mod, q, add] = (out[3 * L + k] as string).split(' ');
      expect(result('class-08/prim-quiz', { N: n, d: 7 }).result).toBe(`${mod}, ${q}, ${add}`);
    });
    // 0 and the largest 9-digit numbers, for the steps that allow them
    const big = gpp(['sts 999999999', 'sts 0', 'count 999999999', 'digits 999999999 0']);
    expect(result('class-08/std-examples', { N: 999999999 }).result).toBe(`sumTillSingle(999999999) = ${big[0]}`);
    expect(result('class-08/std-examples', { N: 0 }).result).toBe(`sumTillSingle(0) = ${big[1]}`);
    expect(result('class-08/cd-dryrun', { N: 999999999 }).result).toBe(`count(999999999) = ${big[2]}`);
    expect(result('class-08/prim-extract', { N: 999999999 }).result).toBe(`999999999 % 10 = ${big[3]?.split(' ')[0]}`);
  });

  it('N!, nCr and perfect squares (in int, as the class code)', () => {
    const fs = Array.from({ length: 13 }, (_, n) => n);
    const out = gpp(fs.map((n) => `fact ${n}`));
    fs.forEach((n, k) => {
      expect(factorial(n)).toBe(Number(out[k]));
      expect(result('class-06-5/fact-def', { N: n }).result).toBe(`${n}! = ${out[k]}`);
    });
    const nr = fs.flatMap((n) => fs.filter((r) => r <= n).map((r) => [n, r] as const));
    const c = gpp(nr.map(([n, r]) => `ncr ${n} ${r}`));
    nr.forEach(([n, r], k) => {
      // 12! fits in an int; (N−R)! × R! too, so the class's int code is exact here
      expect(result('class-06-5/ncr-def', { N: n, R: r }).result).toBe(`${n}C${r} = ${c[k]}`);
    });
    const sq = [...ints(1, 225, 120), 1, 4, 24, 36, 225];
    const s = gpp(sq.map((n) => `square ${n}`));
    sq.forEach((n, k) => {
      const [yes, tries] = (s[k] as string).split(' ');
      expect(result('class-06-5/ps-q', { N: n }).result).toBe(`isPerfect(${n}) → ${yes}`);
      expect(result('class-06-5/ps-approach', { N: n }).result).toBe(`${n} → ${yes} after ${tries} tr${tries === '1' ? 'y' : 'ies'}`);
      expect(rowCells('class-06-5/ps-approach', { N: n }).length).toBe(Number(tries));
    });
  });

  it('logs', () => {
    const bt = [2, 3, 5, 10].flatMap((b) => ints(2, 1000, 30).map((t) => [b, t] as const));
    const l = gpp(bt.map(([b, t]) => `log ${b} ${t}`));
    bt.forEach(([b, t], k) => {
      const [kk, exact] = (l[k] as string).split(' ').map(Number);
      const text = result('class-03/log-2', { base: b, target: t }).result;
      expect(text.endsWith(exact ? `= ${kk}` : `≈ ${(kk as number) - 1}.something`), `${b} ${t}: ${text}`).toBe(true);
    });
  });
});
