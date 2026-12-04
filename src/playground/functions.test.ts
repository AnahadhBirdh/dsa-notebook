// Functions (Class 6.5): the rules of docs/PLAYGROUND.md "Functions (Class 6.5)", for C and C++,
// with the messages as written, and the "Tests" paragraph of that section (every expected value
// there was produced by gcc / g++). The code file's own test (24, 120, 720, sum = 30, rule 7 on its
// line 92) is in tests/c-semantics.json.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { CodeRunDiagram, Lesson, Step } from '../types/lesson';
import { run } from './interpreter';
import { narrateEvent } from './narrate';

const lesson = JSON.parse(readFileSync(join(process.cwd(), 'src', 'lessons', 'class-06-5.json'), 'utf8')) as Lesson;
const step = (id: string) => lesson.sections.flatMap((s) => s.steps).find((s) => s.id === id) as Step & { code: NonNullable<Step['code']> };
const diagram = (id: string) => step(id).diagram as CodeRunDiagram;
/** The quiz / step program as the lesson runs it (the runnable copy only adds the #include lines). */
const program = (id: string) => diagram(id).runAs ?? step(id).code.content;
const runMain = (code: string, lang: 'c' | 'cpp' = 'c', stdin = '') => run(code, { entry: 'main', lang, stdin, trace: true });

describe('the "Tests" paragraph (values from gcc)', () => {
  it.each([
    ['q8', 'Hi\nWelcome\nHome\n'],
    ['q9', 'Hi Hello'],
    ['q10', '1 Hello'],
    ['q11', 'Even Hello '],
    ['q12', '300'],
    ['q13', '300'],
    ['q14', '50'],
  ])('%s prints %j', (id, out) => {
    const r = runMain(program(id));
    expect(r.error).toBeNull();
    expect(r.output).toBe(out);
  });
  it('q15: a compile error on line 2 (b is re-declared in sum2)', () => {
    const r = runMain(step('q15').code.content);
    expect(r.error?.line).toBe(2);
    expect(r.error?.message).toBe('Line 2: a is already a variable of sum2 (a parameter). Declaring it again in the same block is an error. To change it, write `a = 20;` without `int`.');
    expect(r.error?.compiler).toBe("gcc says: 'a' redeclared as different kind of symbol");
  });
  it('factorial in main: Input 4 → 24; Input 13 → 1932053504 with the overflow warning on f=f*i;', () => {
    expect(runMain(program('fact-main'), 'c', '4').output).toBe('24');
    const big = runMain(program('fact-try'), 'c', '13');
    expect(big.output).toBe('1932053504');
    expect(big.warnings.join(' ')).toContain('int overflow');
  });
  it("nCr with Input 5 2: the notes' line Nf/(NRf)*(Rf) gives 40, the fixed Nf/(NRf*Rf) gives 10", () => {
    expect(runMain(step('ncr-main').code.content, 'c', '5 2').output).toBe('40');
    expect(runMain(program('ncr-main'), 'c', '5 2').output).toBe('10');
  });
  it('isPerfect: the "else return false" version says false for 9; the right one: 36 true after 6 rounds, 24 false after 4', () => {
    expect(run(program('ps-bug'), { args: { N: '9' }, lang: 'c' }).returnValue).toBe('false');
    const yes = run(program('ps-ok'), { args: { N: '36' }, lang: 'c' });
    expect([yes.returnValue, yes.loops[0]?.total]).toEqual(['true', 6]);
    const no = run(program('ps-ok'), { args: { N: '24' }, lang: 'c' });
    expect([no.returnValue, no.loops[0]?.total]).toEqual(['false', 4]);
  });
});

describe('the rules table, in C and C++', () => {
  it('print or store a void call: rule 7 (both)', () => {
    const code = '#include <stdio.h>\nvoid max(int a, int b){\n    printf("%d", a);\n}\nint main(){\n    int y = max(50, 40);\n}';
    for (const lang of ['c', 'cpp'] as const) {
      const r = runMain(code, lang);
      expect(r.error?.message).toBe('Line 6: max(50, 40) returns nothing (void), so there is nothing to store. Rule 7: you cannot store or print a call to a void function.');
    }
  });
  it('re-declaring a parameter in the body: an error in both, with each compiler\'s words', () => {
    const code = 'int sum2(int a, int b){\n    int a = 20;\n    return a + b;\n}\nint main(){\n    sum2(1, 2);\n}';
    expect(runMain(code, 'c').error?.compiler).toBe("gcc says: 'a' redeclared as different kind of symbol");
    expect(runMain(code, 'cpp').error?.compiler).toBe("g++ says: declaration of 'int a' shadows a parameter");
    // a block inside the body may use the name again (legal in C and C++)
    expect(runMain('int f(int a){\n    if (a > 0) {\n        int a = 5;\n        return a;\n    }\n    return a;\n}\nint main(){\n    f(1);\n}').error).toBeNull();
  });
  it('`return 5;` in a void function: C warns and runs, C++ stops', () => {
    const code = '#include <stdio.h>\nvoid show(int N){\n    printf("%d\\n", N);\n    return N;\n}\nint main(){\n    show(5);\n}';
    const c = runMain(code, 'c');
    expect(c.error).toBeNull();
    expect(c.output).toBe('5\n');
    expect(c.warnings[0]).toMatch(/^Line 4: 'return' with a value, in function returning void/);
    const cpp = runMain(code.replace('#include <stdio.h>', '#include <cstdio>'), 'cpp');
    expect(cpp.error?.line).toBe(4);
    expect(cpp.error?.compiler).toBe("g++ says: return-statement with a value, in function returning 'void'");
  });
  it('no return on the path that runs: half(10) prints 5, half(7) stops on the closing line', () => {
    const code = '#include <stdio.h>\n\nint half(int N){\n    if(N%2==0){\n        return N/2;\n    }\n}\n\nint main(){\n    printf("%d\\n", half(10));\n    printf("%d\\n", half(7));\n}';
    for (const lang of ['c', 'cpp'] as const) {
      const r = runMain(code, lang);
      expect(r.output).toBe('5\n');
      expect(r.error?.message).toBe('Line 7: half ended without returning a value. In C/C++ the caller gets a garbage value. Add a return for this case.');
    }
  });
  it('a function written below main: C warns and runs, C++ stops', () => {
    const code = '#include <stdio.h>\nint main(){\n    printf("%d", sq(4));\n}\nint sq(int x){\n    return x * x;\n}';
    const c = runMain(code, 'c');
    expect(c.output).toBe('16');
    expect(c.warnings).toContain('Line 3: sq is used before it is defined. Write it above main (rule 1).');
    const cpp = runMain(code, 'cpp');
    expect(cpp.error?.message).toBe('Line 3: sq is used before it is defined. Write it above main (rule 1).');
    expect(cpp.error?.compiler).toBe("g++ says: 'sq' was not declared in this scope");
  });
  it('a function inside another function: an error in both (rule 1)', () => {
    const code = 'int main(){\n    int sq(int x){\n        return x * x;\n    }\n}';
    for (const lang of ['c', 'cpp'] as const) expect(runMain(code, lang).error?.message).toBe('Line 2, col 9: a function cannot be created inside another function (rule 1).');
  });
  it('an unused return value is never an error (rule 5); the narration says it is dropped', () => {
    const code = '#include <stdio.h>\nint sum(int a, int b){\n    return a + b;\n}\nint main(){\n    sum(30, 40);\n}';
    for (const lang of ['c', 'cpp'] as const) {
      const r = runMain(code, lang);
      expect(r.error).toBeNull();
      expect(r.warnings).toEqual([]);
      expect((r.trace ?? []).map(narrateEvent)).toContain('Line 3: return **70**. sum\'s box is removed; back on line 6, `sum(30, 40)` becomes **70**. The returned 70 is not stored or printed, so it is dropped.');
    }
  });
});

describe('call and return narration', () => {
  it('fact(4): copied into n, its own box; return 24, back on the call line', () => {
    const says = (runMain(program('fn-call')).trace ?? []).map(narrateEvent);
    expect(says).toContain('Line 12: call `fact(4)`: 4 is copied into n. fact gets its own box.');
    expect(says).toContain('Line 8: return **24**. fact\'s box is removed; back on line 12, `fact(4)` becomes **24**.');
  });
  it("a void function's last line, and an early `return;`", () => {
    const max = (runMain(diagram('fn-void').runAs as string).trace ?? []).map(narrateEvent);
    expect(max).toContain('Line 11: max ends (last line). Back to line 14.');
    const even = (runMain(program('q11')).trace ?? []).map(narrateEvent);
    expect(even).toContain('Line 6: `return;` ends EvenOdd now; the lines after it are skipped.');
  });
});
