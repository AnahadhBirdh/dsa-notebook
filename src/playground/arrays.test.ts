// v2-arrays (docs/PLAYGROUND.md, "v2-arrays" and "Tests for the interpreter").
import { describe, expect, it } from 'vitest';
import { run } from './interpreter';
import { narrateEvent } from './narrate';

const SEARCH = 'bool search(int arr[], int N, int k){\n    for(int i=0; i<N; i++){\n        if(arr[i]==k){\n            return true;\n        }\n    }\n    return false;\n}';
const MAX4 = 'int max4(int arr[], int N){\n    int max = INT_MIN;\n    for(int i=0; i<4; i++){\n        if(arr[i]>max){\n            max = arr[i];\n        }\n    }\n    return max;\n}';

describe('v2-arrays', () => {
  it('Class 5 search: best, other, worst', () => {
    const arr = [7, 3, 9, 1, 5];
    const go = (k: number) => run(SEARCH, { args: { arr, N: 5, k } });
    expect(go(7).returnValue).toBe('true');
    expect(go(7).loops[0]?.total).toBe(1);
    expect(go(5).returnValue).toBe('true');
    expect(go(5).loops[0]?.total).toBe(5);
    expect(go(4).returnValue).toBe('false');
    expect(go(4).loops[0]?.total).toBe(5);
    expect(run(SEARCH, { args: { arr: '7, 3, 9, 1, 5', N: 5, k: 9 } }).returnValue).toBe('true');
  });
  it('Class 5 max4: 8, the loop runs 4 times, a local max hides the built-in', () => {
    const r = run(MAX4, { args: { arr: '[3, 8, 2, 5, 9, 1]', N: 6 } });
    expect(r.error).toBeNull();
    expect(r.returnValue).toBe('8');
    expect(r.loops[0]?.total).toBe(4);
  });
  it('unset elements and out-of-range indexes are errors', () => {
    const unset = run('int f(int N){\n  int a[5];\n  a[0] = 1;\n  return a[2];\n}', { args: { N: 1 } });
    expect(unset.error?.message).toBe('Line 4: `a[2]` is read before it was given a value (in real C++ it would be a random garbage value).');
    const out = run('int f(int arr[], int N){\n  int s = 0;\n  for(int i=0; i<=N; i++){\n    s += arr[i];\n  }\n  return s;\n}', { args: { arr: [7, 3, 9, 1, 5], N: 5 } });
    expect(out.error?.message).toBe('Line 4: `arr[5]` is out of range: arr has 5 elements (indexes 0 … 4).');
    expect(run('int f(int arr[], int N){ return arr[-1]; }', { args: { arr: [1], N: 1 } }).error?.message).toContain('`arr[-1]` is out of range');
  });
  it('arrays are passed by reference', () => {
    const r = run('void bump(int a[], int N){\n  for(int i=0;i<N;i++){ a[i]++; }\n}\nint go(int N){\n  int x[3] = {1, 2, 3};\n  bump(x, 3);\n  return x[0] + x[1] + x[2];\n}', { entry: 'go', args: { N: 0 } });
    expect(r.error).toBeNull();
    expect(r.returnValue).toBe('9');
  });
  it('initialisers, sizes from variables, 2D', () => {
    expect(run('int f(int N){ int a[5] = {1, 2, 3}; return a[3] + a[0]; }').returnValue).toBe('1');
    expect(run('int f(int N){ int a[] = {4, 5}; return a[1]; }').returnValue).toBe('5');
    expect(run('long f(int N){ long d[N][N]; for(int i=0;i<N;i++){ for(int j=0;j<N;j++){ d[i][j] = i*j; } } return d[N-1][N-1]; }', { args: { N: 4 } }).returnValue).toBe('9');
    const m = run('int sumMat(int m[][100], int N){\n  int s = 0;\n  for(int i=0; i<N; i++){\n    for(int j=0; j<N; j++){ s += m[i][j]; }\n  }\n  return s;\n}', { args: { m: [[1, 2], [3, 4]], N: 2 } });
    expect(m.returnValue).toBe('10');
  });
  it('too big', () => {
    expect(run('void f(int N){\n  int x;\n  long d[N][N];\n}', { args: { N: 5000 } }).error?.message).toMatch(/^Line 3: array too big for the playground/);
  });
  it('constants', () => {
    expect(run('long long f(int N){ return LLONG_MAX; }').returnValue).toBe('9223372036854775807');
    expect(run('int f(int N){ return INT_MAX; }').returnValue).toBe('2147483647');
  });
  it('memory: arrays declared in the function count; array parameters do not', () => {
    const r = run('void fun(int N){\n    int ar[10];\n    int x, y;\n    long z;\n    int arr[N];\n}', { args: { N: 100 } });
    expect(r.peakBytes).toBe(40 + 4 + 4 + 8 + 400);
    expect(run('int f(int arr[], int N){ return arr[0]; }', { args: { arr: [1, 2, 3], N: 3 } }).peakBytes).toBe(0);
  });
  it('trace: reads, writes, declarations and the cells', () => {
    const r = run(SEARCH, { trace: true, args: { arr: [7, 3, 9, 1, 5], N: 5, k: 4 } });
    const says = (r.trace ?? []).map(narrateEvent);
    expect(says).toContain('Line 3: `arr[i]==k` → arr[2] = 9, 9 == 4 → **false**, skip the block.');
    expect(says.at(-1)).toBe('Line 7: return **false**.');
    const ev = (r.trace ?? []).find((e) => e.detail.kind === 'condition' && e.line === 3);
    const arr = ev?.vars.find((v) => v.name === 'arr')?.array;
    expect(arr?.cells[0]).toEqual(['7', '3', '9', '1', '5']);
    expect(arr?.read).toEqual([[0, 0]]);
    expect(arr?.pointers).toEqual([{ name: 'i', index: 0 }]);
    const m = run(MAX4, { trace: true, args: { arr: [3, 8, 2, 5, 9, 1], N: 6 } });
    expect((m.trace ?? []).map(narrateEvent)).toContain('Line 5: `max = arr[i]` → max goes from 3 to **8**.');
    const d = run('void f(int N){\n  int a[5];\n  a[1] = 4;\n}', { trace: true });
    const ds = (d.trace ?? []).map(narrateEvent);
    expect(ds[0]).toBe('Line 2: create `a` with **5** elements (no values yet).');
    expect(ds[1]).toBe('Line 3: `a[1] = 4` → a[1] goes from — to **4**.');
    expect(d.trace?.[1]?.vars.find((v) => v.name === 'a')?.array?.write).toEqual([[0, 1]]);
  });
  it('friendly errors', () => {
    expect(run('int f(int arr[], int N){ return arr; }', { args: { arr: [1], N: 1 } }).error?.message).toContain('is a whole array');
    expect(run('int f(int N){ int a[2][2]; return a[1]; }').error?.message).toContain('whole row');
  });
});

describe('Class 6 (docs/PLAYGROUND.md tests)', () => {
  it('Sum4 → 15, maxarr → 9', () => {
    expect(run('int Sum4(int ar[], int N){\n    int s=0;\n    for(int i=0; i<4; i++){\n        s=s+ar[i];\n    }\n    return s;\n}', { args: { ar: [5, 2, 7, 1, 9, 3], N: 6 } }).returnValue).toBe('15');
    expect(run('int maxarr(int ar[], int N){\n    int max=ar[0];\n    for(int i=0; i<N; i++){\n        if(ar[i]>max){\n            max=ar[i];\n        }\n    }\n    return max;\n}', { args: { ar: [3, 8, 2, 5, 9, 1], N: 6 } }).returnValue).toBe('9');
  });
  it('pSum: long holds 3000000000; int wraps to -1294967296 with a warning', () => {
    const code = (t: string) => `void pSum(int ar[], int N){\n    ${t} s=0;\n    for(int i=0; i<N; i++){\n        s=s+ar[i];\n    }\n    print(s);\n}`;
    const args = { ar: [1000000000, 1000000000, 1000000000], N: 3 };
    expect(run(code('long'), { args }).output).toBe('3000000000\n');
    const r = run(code('int'), { args });
    expect(r.output).toBe('-1294967296\n');
    expect(r.warnings[0]).toMatch(/^Line 4: int overflow/);
  });
  it('10^5 is XOR = 15, with a warning', () => {
    const r = run('int f(int N){ return 10^5; }');
    expect(r.returnValue).toBe('15');
    expect(r.warnings[0]).toBe('Line 1: `10^5` is XOR (a bit operation) in C++, not a power. For 10 to the power 5 use pow(10, 5) or write 100000.');
    expect(run('int f(int N){ return (6 & 3) | 8; }').returnValue).toBe('10');
  });
  it('C++ precedence: ^ is below the comparisons, so i<=10^5 is (i<=10)^5 and never stops', () => {
    expect(run('int f(int N){ int i = 11; return i<=10^5; }').returnValue).toBe('5'); // (0)^5
    expect(run('int f(int N){ int i = 3; return i<=10^5; }').returnValue).toBe('4'); // (1)^5
    expect(run('int f(int N){ return 1 + 2 ^ 3 & 1 | 4 == 4; }').returnValue).toBe('3'); // ((1+2) ^ (3&1)) | (4==4)
    const r = run('void fun(int N){\n    for(int i=1; i<=10^5; i++){\n        print(i);\n    }\n}', { runawayAt: 1000 });
    expect(r.error?.kind).toBe('runaway');
    const r2 = run('void fun(int N){\n    for(int i=1; i<=2^N; i++){\n        print(i);\n    }\n}', { args: { N: 3 }, runawayAt: 1000 });
    expect(r2.error?.kind).toBe('runaway'); // (i<=2)^3 is 2 or 3, never 0
  });
  it('a name declared twice in one scope', () => {
    const r = run('void fun(int N){\n    int ar[10];\n    int x, y;\n    long z;\n    int ar[N];\n}');
    expect(r.error?.message).toBe('Line 5: `ar` is already declared on line 2');
  });
});
