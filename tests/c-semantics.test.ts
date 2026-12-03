// C, exactly like gcc (docs/LANGUAGES.md; tests/c-semantics.json): the output of each program must
// equal gcc -std=c11's output character for character; the Class 6.5 file's deliberate mistake must
// be the compile error on line 92 with our message (and no output at all: it doesn't compile).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { run } from '../src/playground/interpreter';

interface CCase {
  id: string;
  code: string;
  stdin: string;
  expectOutput?: string;
  expectCompileError?: { line: number; gccMessage: string; playgroundMessage: string };
}

const file = JSON.parse(readFileSync(join(process.cwd(), 'tests', 'c-semantics.json'), 'utf8')) as { cases: CCase[] };
const results: { id: string; ok: boolean }[] = [];

describe('C semantics (gcc)', () => {
  it.each(file.cases.map((c) => [c.id, c] as const))('%s', (_id, c) => {
    const r = run(c.code, { lang: 'c', entry: 'main', stdin: c.stdin });
    if (c.expectCompileError) {
      const ok = r.error?.line === c.expectCompileError.line && r.error.message === c.expectCompileError.playgroundMessage && r.output === '' && r.error.compiler === `gcc says: ${c.expectCompileError.gccMessage}`;
      results.push({ id: c.id, ok });
      expect(r.error?.line).toBe(c.expectCompileError.line);
      expect(r.error?.message).toBe(c.expectCompileError.playgroundMessage);
      expect(r.error?.compiler).toBe(`gcc says: ${c.expectCompileError.gccMessage}`);
      expect(r.output).toBe('');
      return;
    }
    results.push({ id: c.id, ok: r.error === null && r.output === c.expectOutput });
    expect(r.error).toBeNull();
    expect(r.output).toBe(c.expectOutput);
  });
  afterAll(() => {
    const ok = results.filter((r) => r.ok).length;
    process.stdout.write(`\nC semantics: ${ok} exact, ${results.length - ok} wrong · ${file.cases.length} programs (gcc output)\n`);
  });
});

describe('C rules and errors', () => {
  const err = (code: string) => run(code, { lang: 'c', entry: 'main' }).error?.message;
  it('C++ features give the C error', () => {
    expect(err('#include <stdio.h>\nint main(){ int x = 1; cout << x; return 0; }')).toBe('Line 2, col 24: `cout` is C++. In C, use `printf("%d\\n", x);`');
    expect(err('int main(){ int x; cin >> x; return 0; }')).toBe('Line 1, col 20: `cin` is C++. In C, use `scanf("%d", &x);`');
    expect(err('using namespace std;\nint main(){ return 0; }')).toBe('Line 1, col 1: `using namespace` is C++. C has no namespaces: remove this line.');
    expect(err('void f(int &x){ x = 1; }\nint main(){ return 0; }')).toBe('Line 1, col 12: References (`int &x`) are C++. In C, return the value instead (or pass a pointer, coming later).');
    expect(err('#include <iostream>\nint main(){ return 0; }')).toBe('Line 1, col 1: `<iostream>` is a C++ header. In C, use `#include <stdio.h>` (printf, scanf).');
    expect(err('int main(){ vector<int> v; return 0; }')).toBe('Line 1, col 13: `vector` is C++ (the STL). In C, use an array: `int a[n];`');
  });
  it('bool needs <stdbool.h> in C', () => {
    expect(err('int main(){ bool ok = 1; return 0; }')).toBe('Line 1, col 13: `bool` needs `#include <stdbool.h>` in C (or use int: 0 is false, 1 is true).');
    expect(run('#include <stdio.h>\n#include <stdbool.h>\nint main(){ bool ok = true; printf("%d\\n", ok); return 0; }', { lang: 'c', entry: 'main' }).output).toBe('1\n');
  });
  it('storing a void call: rule 7 too', () => {
    expect(err('void f(int a){ }\nint main(){ int y = f(3); return 0; }')).toBe('Line 2: f(3) returns nothing (void), so there is nothing to store. Rule 7 in the notes: you cannot store or print a call to a void function.');
  });
  it('printf type mistakes are explained (gcc would print garbage)', () => {
    expect(err('#include <stdio.h>\nint main(){ double d = 2.5; printf("%d", d); return 0; }')).toBe('Line 2: %d prints a whole number, but `d` is a double: use %f (or %.2f)');
    expect(err('#include <stdio.h>\nint main(){ long long y = 5; printf("%d", y); return 0; }')).toBe('Line 2: %d prints an int, but `y` is a long long: use %lld');
    expect(err('#include <stdio.h>\nint main(){ printf("%d %d", 1); return 0; }')).toBe('Line 2: printf has 2 % codes but 1 value after the text');
  });
  it('printf rounds like glibc (exact value, ties to even)', () => {
    const out = run('#include <stdio.h>\nint main(){ printf("%.0f %.0f %.1f %.2f %f %e %g %g\\n", 0.5, 2.5, 0.25, 1.005, 1.0/3, 12345.678, 0.0001, 1234567.0); return 0; }', { lang: 'c', entry: 'main' }).output;
    expect(out).toBe('0 2 0.2 1.00 0.333333 1.234568e+04 0.0001 1.23457e+06\n');
  });
  it('scanf past the end of the Input box', () => {
    const r = run('#include <stdio.h>\nint main(){\n  int a, b;\n  scanf("%d", &a);\n  scanf("%d", &b);\n  printf("%d", a + b);\n  return 0;\n}', { lang: 'c', entry: 'main', stdin: '5' });
    expect(r.error?.message).toBe('The program wanted more input (line 5), but the Input box is empty.');
  });
});
