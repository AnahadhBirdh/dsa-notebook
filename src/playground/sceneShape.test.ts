// The Playground picks its picture from the code's shape, and the nested-loops picture must pass
// its checks first (docs: "never a confident wrong picture").
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildCodeRun } from '../lib/codeRun';
import { rowsFromTable } from '../lib/nestedRows';
import { run } from './interpreter';
import type { RunInfo } from './protocol';
import { nestedProblems, recursiveFunctions, shapeOf } from './sceneShape';
import { whyUnknown } from './honest';
import { analysisInfo } from './analysisInfo';

const runC = (code: string) => run(code, { lang: 'c', entry: 'main' }) as unknown as RunInfo;
const NQUEENS = readFileSync(new URL('./fixtures/nqueens.c', import.meta.url), 'utf8');

const BOARD_TWICE = `#include <stdio.h>
int helper(int x) {
    int s = 0;
    for (int k = 0; k < x; k++) s += k;
    return s;
}
void board(int n) {
    for (int r = 0; r < n; r++) {
        for (int c = 0; c < n; c++) printf("%d", (r + c) % 2);
        printf("\\n");
    }
}
int main(void) {
    board(3);
    board(3);
    printf("%d\\n", helper(4));
    return 0;
}`;

describe('the Playground picks an honest picture', () => {
  it('N-Queens: the recursion (call stack), not the board-printing loops', () => {
    expect(recursiveFunctions(NQUEENS, 'c')).toEqual(['solve']);
    const r = runC(NQUEENS);
    expect(r.error).toBeNull();
    expect(shapeOf(r, NQUEENS, 'c')).toBe('calls');
  });

  it('a function with nested loops called twice: the 1st call only, with its own loop lines', () => {
    const r = runC(BOARD_TWICE);
    expect(r.output).toBe('010\n101\n010\n010\n101\n010\n6\n');
    const outer = r.loops.find((l) => l.line === 8);
    expect(outer?.starts).toBe(2);
    expect(shapeOf(r, BOARD_TWICE, 'c')).toBe('nested');
    const table = buildCodeRun({ type: 'code-run', view: 'iterations' } as never, r, null).frames.at(-1)?.table;
    expect(table?.rows.map((x) => x.outer)).toEqual(['0', '1', '2']);
    expect(table?.starts).toBe(2);
    expect([table?.outer, table?.inner]).toEqual([3, 9]);
    // lit lines: the board's loops (8, 9), not the first loop written in the file (line 3)
    const p = rowsFromTable(table as never, BOARD_TWICE);
    expect(p.lines).toEqual({ outer: 8, inner: 9, body: 9 });
    expect(p.starts).toBe(2);
  });

  it('the picture falls back to step by step when a check fails', () => {
    const r = runC(BOARD_TWICE);
    // the same run against code whose lines are not those loops
    expect(nestedProblems(r, BOARD_TWICE.replace(/for \(int r/, 'int z; (int r'))).toContain('line 8 is not a loop head');
    // an inner loop that only runs on some rounds: rows ≠ outer rounds
    const sometimes = `#include <stdio.h>
int main(void) {
    int t = 0;
    for (int i = 0; i < 4; i++) {
        if (i % 2 == 0) {
            for (int j = 0; j < 2; j++) t++;
        }
    }
    printf("%d\\n", t);
    return 0;
}`;
    const s = runC(sometimes);
    expect(nestedProblems(s, sometimes)).toEqual(['2 rows but the outer loop ran 4 times']);
    expect(shapeOf(s, sometimes, 'c')).toBe('trace');
  });

  it('plain nested loops still get the nested picture', () => {
    const code = `#include <stdio.h>
int main(void) {
    int t = 0;
    for (int i = 1; i <= 3; i++) {
        for (int j = 1; j <= i; j++) t++;
    }
    printf("%d\\n", t);
    return 0;
}`;
    const r = runC(code);
    expect(nestedProblems(r, code)).toEqual([]);
    expect(shapeOf(r, code, 'c')).toBe('nested');
  });

  it('no growth answer for N-Queens: says why (the size is fixed by #define)', () => {
    const a = analysisInfo({ source: NQUEENS, entry: 'main', args: {}, lang: 'c' });
    expect(a.time.cx).toBeNull();
    expect(a.tleLine).toBeNull();
    expect(whyUnknown(a, NQUEENS)).toBe('No growth answer: the size is fixed in the code (`#define N 4`), so nothing grows with an input. To compare, change N and run again.');
  });
});
