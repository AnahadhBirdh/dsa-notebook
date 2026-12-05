// The playground interpreter (docs/PLAYGROUND.md, "Tests for the interpreter").
import { describe, expect, it } from 'vitest';
import type { Lesson, LoopRunDiagram, Step } from '../types/lesson';
import { formatDouble } from './format';
import { run, TRACE_CAP } from './interpreter';
import { narrateEvent } from './narrate';
import { parseProgram } from './parser';
import { runnableCode } from '../lib/runnableCode';
import { langOfTag } from '../lang';

const lessons = Object.values(import.meta.glob<Lesson>('../lessons/*.json', { eager: true, import: 'default' })).sort(
  (a, b) => a.classNumber - b.classNumber,
);
const codeSteps = lessons.flatMap((lesson) =>
  lesson.sections
    .flatMap((s) => s.steps)
    .map((step, k) => ({ lesson, step, number: k + 1 }))
    .filter((x): x is { lesson: Lesson; step: Step & { code: NonNullable<Step['code']> }; number: number } => x.step.code !== undefined),
);
const sampleArgs = (step: Step) => {
  const d = step.diagram as { n?: number; m?: number };
  return { N: d.n ?? 10, M: d.m ?? 5 };
};
const find = (classNumber: number, number: number) => {
  const s = codeSteps.find((x) => x.lesson.classNumber === classNumber && x.number === number);
  if (!s) throw new Error(`no code at Class ${classNumber} step ${number}`);
  return s.step;
};
const runStep = (classNumber: number, number: number) => {
  const step = find(classNumber, number);
  return run(step.code.content, { args: sampleArgs(step) });
};

describe('every code block in the lessons', () => {
  it('finds them', () => expect(codeSteps.length).toBeGreaterThanOrEqual(16));
  it.each(codeSteps.map(({ lesson, step, number }) => [`Class ${lesson.classNumber} step ${number}`, step] as const))('%s runs in the playground (or is "coming soon")', (_n, step) => {
    const r = runnableCode(step);
    if (r.kind === 'template') {
      // a syntax template (Class 6.5 `out_type fname(…)`): its step says it is not runnable
      expect((step.extra ?? []).join(' ')).toMatch(/not runnable/);
      return;
    }
    if (r.kind === 'coming-soon') {
      expect(r.reason).toMatch(/arrays|vectors|strings|pointers/); // only features of a later version
      return;
    }
    const lang = langOfTag(step.code.language);
    expect(() => parseProgram(r.code, lang)).not.toThrow();
    const d = step.diagram.type === 'code-run' ? step.diagram : null;
    const args = d ? (d.entry === 'main' ? {} : Object.fromEntries(Object.entries(d.args ?? d.scenarios?.[0]?.args ?? {}).map(([k, v]) => [k, String(v)]))) : sampleArgs(step);
    const result = run(r.code, { args, entry: d?.entry, stdin: d?.stdin ?? '', lang, maxWork: 2_000_000, runawayAt: 200_000 });
    // A compile error the notes contain on purpose and the step's Extra explains (Class 6: two
    // arrays named `ar`), or that the step expects (Class 6.5 expectError): reported, not run around.
    const explained = result.error?.kind === 'name' && /already declared/.test(result.error.message) && (step.extra ?? []).some((x) => /playground will report/.test(typeof x === 'string' ? x : x.text));
    const expected = d?.expectError !== undefined && result.error !== null;
    expect(result.error === null || result.error.kind === 'runaway' || result.error.kind === 'limit' || explained || expected, result.error?.message).toBe(true);
  });

  it('countfactor(10) = 4, its loop runs 10 times', () => {
    const r = runStep(1, 11);
    expect(r.entryCall).toBe('countfactor(10)');
    expect(r.returnValue).toBe('4');
    expect(r.loops.map((l) => l.total)).toEqual([10]);
  });
  it('countFactorsOpt(36) = 9 with 6 iterations', () => {
    const r = runStep(1, 20);
    expect(r.returnValue).toBe('9');
    expect(r.loops.map((l) => l.total)).toEqual([6]);
  });
  it('Class 3 single loops: N (N = 5), 100, 48, N (N = 6), N (N = 6), N + M', () => {
    expect(runStep(3, 5).loops.map((l) => l.total)).toEqual([5]);
    expect(runStep(3, 15).loops.map((l) => l.total)).toEqual([100]);
    expect(runStep(3, 16).loops.map((l) => l.total)).toEqual([48]);
    expect(runStep(3, 17).loops.map((l) => l.total)).toEqual([6]);
    expect(runStep(3, 18).loops.map((l) => l.total)).toEqual([6]);
    expect(runStep(3, 19).loops.map((l) => l.total)).toEqual([4, 3]);
  });
  it('halving from 16 → 4 = log₂16; doubling to 10 → 4', () => {
    expect(runStep(3, 20).loops.map((l) => l.total)).toEqual([4]);
    const doubling = runStep(3, 23);
    expect(doubling.loops.map((l) => l.total)).toEqual([4]);
    expect(doubling.output).toBe('1\n2\n4\n8\n');
  });
  it('i = 0; i = i*2 → ∞: stopped as an infinite loop that names line 2', () => {
    const r = runStep(3, 22);
    expect(r.error?.kind).toBe('runaway');
    expect(r.error?.message).toBe(
      'Stopped after 10,000,000 loop iterations: this looks like an infinite loop. Check how the loop variable changes (Line 2).',
    );
    expect(r.error?.line).toBe(2);
  });
  it('nested inner totals 10 / 30 / 9 / 10 / 10', () => {
    const inner = (n: number) => {
      const r = runStep(3, n);
      return (r.loops.find((l) => l.parentLine !== null) as { total: number }).total;
    };
    expect([25, 26, 27, 28, 29].map(inner)).toEqual([10, 30, 9, 10, 10]);
  });
  it('nested: the inner count per outer value', () => {
    const r = runStep(3, 28); // j <= i, N = 4
    const inner = r.loops.find((l) => l.parentLine !== null);
    expect(inner?.outerVar).toBe('i');
    expect(inner?.runs.map(({ outer, count }) => ({ outer, count }))).toEqual([
      { outer: '1', count: 1 },
      { outer: '2', count: 2 },
      { outer: '3', count: 3 },
      { outer: '4', count: 4 },
    ]);
    expect(inner?.runs[3]?.values).toEqual(['1', '2', '3', '4']); // j's values in the round i = 4
    const never = runStep(3, 29).loops.find((l) => l.parentLine !== null);
    expect(never?.runs.map((x) => x.count)).toEqual([10, 0, 0]);
  });
  it('the loop sizes match the loop-run diagrams', () => {
    for (const { step } of codeSteps) {
      if (step.diagram.type !== 'loop-run') continue;
      const d = step.diagram as LoopRunDiagram;
      const r = run(step.code.content, { args: sampleArgs(step) });
      if (r.error) continue; // the infinite one
      expect(r.loops.filter((l) => l.parentLine === null).length).toBe(d.loops.length);
    }
  });
});

describe('the language', () => {
  const out = (src: string, args = {}) => run(src, { args });

  it('integer division and remainder truncate toward zero', () => {
    expect(out('void f(){ print(-7 / 2, -7 % 2, 7 / -2, 7 % -2, 7 / 2); }').output).toBe('-3 -1 -3 1 3\n');
  });
  it('int overflow wraps and warns', () => {
    const r = out('int x = 50000 * 50000;\nvoid f(){ print(x); }');
    expect(r.output).toBe('-1794967296\n');
    expect(r.warnings).toEqual(["Line 1: int overflow: 50000 * 50000 doesn't fit in int. Use long long."]);
    const r2 = out('void f(int N){\n  int i = 46341;\n  print(i * i);\n}');
    expect(r2.warnings[0]).toBe("Line 3: int overflow: 46341 * 46341 doesn't fit in int. Use long long.");
  });
  it('long long does not overflow at 10^18', () => {
    const r = out('void f(){\n  long long a = 1000000000;\n  long long b = a * a;\n  print(b, 1000000000LL * 1000000000);\n}');
    expect(r.output).toBe('1000000000000000000 1000000000000000000\n');
    expect(r.warnings).toEqual([]);
  });
  it('doubles print like cout', () => {
    expect(out('void f(){ print(10 / 4.0, sqrt(2), pow(2, 10), 1.0 / 3); }').output).toBe('2.5 1.41421 1024 0.333333\n');
    expect(formatDouble(1e6)).toBe('1e+06');
    expect(formatDouble(0.00001)).toBe('1e-05');
  });
  it('cout, endl and "\\n"', () => {
    expect(out('void f(int N){ cout << "N = " << N << endl; std::cout << N * 2 << "\\n"; }', { N: 7 }).output).toBe('N = 7\n14\n');
  });
  it('if / else if / else, while, do-while, break, continue, ternary, && || !', () => {
    const src = `int f(int N){
      int s = 0, i = 0;
      while (true) { i++; if (i > N) break; if (i % 2 == 0) continue; s += i; }
      do { s -= 1; } while (s > 100);
      int t = (s > 5 && !(s == 7)) || false ? 1 : 2;
      if (t == 1) s = s * 10; else if (t == 2) s = -1; else s = 0;
      return s;
    }`;
    expect(out(src, { N: 5 }).returnValue).toBe('80'); // 1+3+5 = 9 → 8 → t = 1 → 80
  });
  it('functions, recursion and main', () => {
    expect(out('int fact(int n){ if(n <= 1) return 1; return n * fact(n - 1); }', { n: 10 }).returnValue).toBe('3628800');
    expect(out('int main(){ print(2 + 3); return 0; }').output).toBe('5\n');
    expect(out('int sq(int x){ return x*x; }\nvoid go(int N){ print(sq(N)); }', { x: 9 }).entryCall).toBe('sq(9)'); // the first function is the default
    expect(run('int sq(int x){ return x*x; }\nvoid go(int N){ print(sq(N)); }', { entry: 'go', args: { N: 9 } }).output).toBe('81\n');
  });
  it('counts work: loop-body runs + calls', () => {
    expect(out('int f(int N){ int c = 0; for(int i=1;i<=N;i++){ c++; } return c; }', { N: 10 }).work).toBe(11);
  });
});

describe('errors in plain words', () => {
  const error = (src: string) => run(src).error?.message;
  it('syntax: missing ;', () => {
    expect(error('void fun(int N){\n    for(int i=1; i<N i++){\n    }\n}')).toBe("Line 2, col 21: expected ';' after `i<N`");
    expect(error('void f(){\n  int x = 5\n  print(x);\n}')).toBe("Line 2, col 12: expected ';' after `int x = 5`");
  });
  it('unknown name, type, runtime', () => {
    expect(error('void f(){\n  int c = 0;\n  s = 5;\n}')).toBe('Line 3: `s` is used but never declared');
    expect(error('void f(){ double d = 2.5; int x = 7 % d; }')).toBe('Line 1: % needs whole numbers');
    expect(error('void f(){\n  int z = 0;\n  int x = 5 / z;\n}')).toBe('Line 3: division by zero');
  });
  it('not supported yet', () => {
    expect(error('void f(){ int* p; }')).toContain('Not supported in the playground yet: pointers');
    expect(error('void f(){ stack<int> st; }')).toContain('Not supported in the playground yet: `stack` (it comes with v6: stacks, queues, heaps)');
    expect(error('void f(){ string s = "hi"; }')).toContain('Not supported in the playground yet: strings');
    expect(error('void f(){ int a[3]; memset(a, 0, 3); }')).toContain('Not supported in the playground yet: the function `memset`');
  });
  it('cin >> reads from the Input box (Part 16); past the end: the program wanted more input', () => {
    const code = 'void f(){\n  int a, b;\n  long long c;\n  cin >> a >> b;\n  cin >> c;\n  print(a + b, c);\n}';
    expect(run(code, { stdin: '3 4\n3000000000' }).output).toBe('7 3000000000\n');
    expect(run(code, { stdin: '3 4' }).error?.message).toBe('The program wanted more input (line 5), but the Input box is empty.');
    expect(run(code, { stdin: '3 x' }).error?.message).toBe('Line 4: the Input box has `x` next, but a whole number is expected');
  });
  it('recursion without a base case', () => {
    const r = run('int f(int n){\n  return f(n - 1);\n}');
    expect(r.error?.kind).toBe('recursion');
    expect(r.error?.message).toMatch(/^Stopped: more than [\d,]+ nested calls \(Line 2\)\. Is the base case missing\?$/);
  });
  it('the runaway stop names the busiest loop', () => {
    const r = run('void f(int N){\n  for(int i=0;i<3;i++){}\n  int k = 1;\n  while(k > 0){\n    k = 1;\n  }\n}');
    expect(r.error?.message).toContain('(Line 4)');
  });
});

describe('trace (step-through)', () => {
  it('records each event with the variables at that moment', () => {
    const r = run('void fun(int N){\n    for(int i=1; i<N; i=i*2){\n        print(i);\n    }\n}', { trace: true, args: { N: 10 } });
    const says = (r.trace ?? []).map(narrateEvent);
    expect(says.slice(0, 4)).toEqual([
      'Line 2: create `i` = **1**.',
      'Line 2: check `i<N` → 1 < 10 → **true**, go inside.',
      'Line 3: print → output **1**.',
      'Line 2: `i=i*2` → i goes from 1 to **2**.',
    ]);
    expect(says.at(-1)).toBe('Line 2: check `i<N` → 16 < 10 → **false**, leave the loop.');
    const update = r.trace?.[3];
    expect(update?.vars).toEqual([
      { name: 'N', value: '10' },
      { name: 'i', value: '2' },
    ]);
  });
  it('if conditions, calls and returns', () => {
    const r = run('int countfactor(int N){\n  int c=0;\n  for(int i=1; i<=N; i++){\n    if(N%i==0){\n      c++;\n    }\n  }\n  return c;\n}', { trace: true, args: { N: 3 } });
    const says = (r.trace ?? []).map(narrateEvent);
    expect(says).toContain('Line 4: `N%i==0` → 3 % 2 = 1 → **false**, skip the block.');
    expect(says).toContain('Line 4: `N%i==0` → 3 % 3 = 0 → **true**, run the block.');
    expect(says.at(-1)).toBe('Line 8: return **2**.');
    const calls = run('int sq(int x){\n  return x*x;\n}\nvoid go(int N){\n  print(sq(N));\n}', { entry: 'go', trace: true, args: { N: 5 } });
    expect((calls.trace ?? []).map(narrateEvent)).toContain('Line 5: call `sq(5)`: 5 is copied into x. sq gets its own box.');
  });
  it('stops recording after 2,000 events', () => {
    const r = run('void f(int N){ for(int i=0;i<N;i++){} }', { trace: true, args: { N: 5000 } });
    expect(r.trace).toHaveLength(TRACE_CAP);
    expect(r.traceCut).toBe(true);
  });
});
