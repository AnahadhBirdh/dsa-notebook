// #define NAME value: a constant the lexer swaps in wherever NAME is written. Expected output from gcc.
import { describe, expect, it } from 'vitest';
import { run } from './interpreter';

const NQUEENS = "#include <stdio.h>\n#include <stdlib.h>\n\n#define N 4\n\n// queenCol[row] stores the column of the queen in that row.\nint isSafe(const int queenCol[], int row, int col) {\n    for (int prevRow = 0; prevRow < row; prevRow++) {\n        int prevCol = queenCol[prevRow];\n\n        if (prevCol == col || abs(prevCol - col) == row - prevRow) {\n            return 0;\n        }\n    }\n\n    return 1;\n}\n\nvoid printBoard(const int queenCol[]) {\n    for (int row = 0; row < N; row++) {\n        for (int col = 0; col < N; col++) {\n            printf(\"%d \", queenCol[row] == col ? 1 : 0);\n        }\n        printf(\"\\n\");\n    }\n    printf(\"\\n\");\n}\n\nint solve(int queenCol[], int row) {\n    if (row == N) {\n        printBoard(queenCol);\n        return 1;\n    }\n\n    int solutions = 0;\n\n    for (int col = 0; col < N; col++) {\n        if (isSafe(queenCol, row, col)) {\n            queenCol[row] = col;\n            solutions += solve(queenCol, row + 1);\n        }\n    }\n\n    return solutions;\n}\n\nint main(void) {\n    int queenCol[N];\n    int total = solve(queenCol, 0);\n\n    printf(\"Total solutions: %d\\n\", total);\n    return 0;\n}\n";

const runMain = (code: string, lang: 'c' | 'cpp') => run(code, { lang, entry: 'main' });

describe('#define', () => {
  it('N-Queens with #define N 4 (recursion): same output as gcc', () => {
    const r = runMain(NQUEENS, 'c');
    expect(r.error).toBeNull();
    expect(r.output).toBe("0 1 0 0 \n0 0 0 1 \n1 0 0 0 \n0 0 1 0 \n\n0 0 1 0 \n1 0 0 0 \n0 0 0 1 \n0 1 0 0 \n\nTotal solutions: 2\n");
  });
  it('a #define can use an earlier one; #undef; C++ too', () => {
    const code = '#include <iostream>\nusing namespace std;\n#define MOD 1000000007\n#define BIG (MOD - 7)\nint main() {\n  long long x = BIG;\n  cout << x % 10 << endl;\n  return 0;\n}';
    const r = runMain(code, 'cpp');
    expect(r.error).toBeNull();
    expect(r.output).toBe('0\n');
    const u = runMain('#include <stdio.h>\n#define N 3\n#undef N\nint main(void) {\n  printf("%d", N);\n  return 0;\n}', 'c');
    expect(u.error?.message).toContain('`N` is used but never declared');
  });
  it('errors point at the name where it is used; macros with ( ) get a clear message', () => {
    const r = runMain('#include <stdio.h>\n#define N 4\nint main(void) {\n  int a[N];\n  printf("%d", a[N]);\n  return 0;\n}', 'c');
    expect(r.error?.line).toBe(5);
    const f = runMain('#include <stdio.h>\n#define SQ(x) ((x) * (x))\nint main(void) {\n  return 0;\n}', 'c');
    expect(f.error?.message).toContain('macros with ( )');
    expect(f.error?.line).toBe(2);
  });
});
