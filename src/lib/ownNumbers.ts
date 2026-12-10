// "Change the numbers" for steps WITHOUT code (the code steps use src/lib/tryIt.ts): a recipe per
// step rebuilds the step's diagram for the student's own numbers, in the same format the lesson file
// uses, so the same component animates it. Two kinds:
//   - rebuild: the whole diagram is about one input (a dry run of count(6432), gcd(18, 24), …);
//     the student's number replaces it.
//   - add a row: a table of several examples from the notes (198, 98897, 99993, 0); the notes' rows
//     stay and the student's number is added on top as a highlighted row (`mine`).
// Only a copy of the step is changed; the notes are never edited. Every value is worked out the way
// the class's C/C++ code does it (int division, %), and src/lib/ownNumbers.test.ts checks them
// against g++.
import type {
  Diagram,
  FactorColumnsDiagram,
  NumberLineDiagram,
  Step,
  TraceRow,
  TraceTableDiagram,
} from '../types/lesson';

export interface OwnInput {
  id: string;
  name: string;
  /** The notes' value: the control starts here and "unchanged" means this value. */
  value: number;
  min: number;
  max: number;
  /** A pick from a list: the value is the index (shown as a drop-down, not − / +). */
  options?: string[];
}

export type OwnValues = Record<string, number>;
/** The inputs a recipe gets (each recipe reads only its own: buildOwn fills every one it declares). */
export interface In { a: number; b: number; N: number; R: number; d: number; base: number; target: number }
export type Built = { diagram: Diagram; result: string } | { error: string };

export interface Recipe {
  inputs: OwnInput[];
  /** 'row': the notes' examples stay and the student's row is added; 'rebuild': replaced. */
  kind: 'rebuild' | 'row';
  build: (notes: Diagram, v: In) => Built;
  /** After one input changed, keep the others sensible (e.g. move b along with a). */
  adjust?: (v: OwnValues, changed: string, before: OwnValues) => OwnValues;
}

// ---------- helpers (integer maths as in C) ----------

const div = (a: number, b: number) => Math.trunc(a / b);
export function factorsOf(n: number): number[] {
  const out: number[] = [];
  for (let i = 1; i <= n; i++) if (n % i === 0) out.push(i);
  return out;
}
export function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}
const isqrt = (n: number) => {
  let r = Math.floor(Math.sqrt(n));
  while (r * r > n) r--;
  while ((r + 1) * (r + 1) <= n) r++;
  return r;
};
const list = (xs: (number | string)[]) => xs.join(', ');
export function factorial(n: number): number {
  let f = 1;
  for (let i = 2; i <= n; i++) f *= i;
  return f;
}
export function digitRounds(n: number): number[] {
  const sums: number[] = [];
  while (n > 9) {
    let s = 0;
    for (let m = n; m > 0; m = div(m, 10)) s += m % 10;
    sums.push(s);
    n = s;
  }
  return sums;
}
export function reverseNumber(n: number): number {
  let r = 0;
  for (; n > 0; n = div(n, 10)) r = r * 10 + (n % 10);
  return r;
}
const INT_MAX = 2147483647;

function trace(notes: Diagram): TraceTableDiagram {
  if (notes.type !== 'trace-table') throw new Error(`expected a trace-table, got ${notes.type}`);
  return notes;
}

/** The notes' table with the student's row on top (highlighted); footer and fix stay. */
function withRow(notes: Diagram, row: TraceRow): TraceTableDiagram {
  const t = trace(notes);
  const { narration: _drop, ...rest } = t;
  void _drop;
  return { ...rest, rows: [{ ...row, mine: true }, ...t.rows.map((r) => ({ ...r }))] };
}

const tooBig = (name: string, value: number, max: number, why = 'to draw here') =>
  ({ error: `${name} = ${value} is too big ${why} (try up to ${max}).` });

// ---------- class 0: primes and gcd ----------

function primeText(n: number): string {
  const fs = factorsOf(n);
  if (n === 1) return '1 has only one factor: 1. A prime needs exactly two, so **1 is not prime**.';
  if (fs.length === 2) return `${n} has exactly two factors: **1** and **${n}**. That is what prime means.`;
  return `${n} has ${fs.length} factors: ${list(fs)}. More than two, so **${n} is not prime**.`;
}
const primeWord = (n: number) => (factorsOf(n).length === 2 ? 'prime' : 'not prime');

const primes: Recipe = {
  kind: 'rebuild',
  inputs: [
    { id: 'a', name: 'a', value: 7, min: 1, max: 100 },
    { id: 'b', name: 'b', value: 6, min: 1, max: 100 },
  ],
  build(notes, { a, b }) {
    const d = notes as FactorColumnsDiagram;
    const diagram: FactorColumnsDiagram = {
      ...d,
      columns: [a, b].map((n) => ({ number: n, factors: factorsOf(n), label: primeWord(n) })),
      narration: [primeText(a), primeText(b)],
    };
    return { diagram, result: `${a} is ${primeWord(a)}, ${b} is ${primeWord(b)}` };
  },
};

function gcdRecipe(a0: number, b0: number): Recipe {
  return {
    kind: 'rebuild',
    inputs: [
      { id: 'a', name: 'a', value: a0, min: 1, max: 100 },
      { id: 'b', name: 'b', value: b0, min: 1, max: 100 },
    ],
    build(notes, { a, b }) {
      const d = notes as FactorColumnsDiagram;
      const g = gcd(a, b);
      const { narration: _n, ...rest } = d;
      void _n;
      const diagram: FactorColumnsDiagram = { ...rest, columns: [a, b].map((n) => ({ number: n, factors: factorsOf(n) })), highlight: g, result: g };
      return { diagram, result: `gcd(${a}, ${b}) = ${g}` };
    },
  };
}

// ---------- class 1: factors ----------

/** The √N loop of the notes: for(i=1; i*i<=N; i++) if(N%i==0) c += 2 (with the fix: +1 when i == N/i). */
function sqrtRows(N: number, style: 'long' | 'short') {
  const rows: TraceRow[] = [];
  let buggy = 0;
  let i = 1;
  for (; i * i <= N; i++) {
    const head = [String(i), `${i}*${i} <= ${N}`, `${N}%${i}==0`];
    if (N % i !== 0) {
      rows.push({ cells: [...head, ''], status: 'false', markCell: 2, say: `i = ${i}: ${i * i} <= ${N}, so we check. ${N} % ${i} = ${N % i}, not 0: ${i} is not a factor. Nothing changes.` });
      continue;
    }
    const j = div(N, i);
    buggy += 2;
    if (i === j) {
      rows.push({
        cells: [...head, `${i} & ${i}, c+=2`],
        status: 'error',
        markCell: 3,
        say: `i = ${i}: ${i * i} <= ${N}, and ${N} % ${i} = 0. The partner is ${N}/${i} = ${i}, the same number! Adding 2 counts ${i} twice: c = ${buggy}, which is wrong.`,
      });
    } else {
      rows.push({
        cells: [...head, style === 'long' ? `${i} & ${j} are factors, c+=2` : `${i} & ${j}, c+=2`],
        status: 'ok',
        say: `i = ${i}: ${i * i} <= ${N}, and ${N} % ${i} = 0: ${i} and its partner ${j} are factors. c becomes ${buggy}.`,
      });
    }
  }
  const rounds = i - 1;
  rows.push({ cells: [String(i), `${i}*${i} <= ${N}`, '', 'break'], status: 'break', markCell: 1, say: `i = ${i}: ${i}×${i} = ${i * i} > ${N}, so the condition fails and the loop stops (break).` });
  return { rows, buggy, rounds, square: isqrt(N) ** 2 === N };
}

function dryRunRecipe(n0: number, withFix: boolean): Recipe {
  return {
    kind: 'rebuild',
    inputs: [{ id: 'N', name: 'N', value: n0, min: 1, max: 200 }],
    build(notes, { N }) {
      const t = trace(notes);
      const { rows, buggy, rounds, square } = sqrtRows(N, withFix ? 'short' : 'long');
      const fs = factorsOf(N);
      const { footer: _f, footerSay: _fs, fix: _x, fixSay: _xs, narration: _n, ...rest } = t;
      void _f; void _fs; void _x; void _xs; void _n;
      const base: TraceTableDiagram = { ...rest, header: `N = ${N}, c = 0`, rows };
      if (withFix) {
        const fixSay = square
          ? `The fix: when i == N/i, add only 1. Then c = **${fs.length}**, and ${N} really has ${fs.length} factors: ${list(fs)}.`
          : `The fix: when i == N/i, add only 1. ${N} is not a perfect square, so no i has i == N/i here and c stays **${fs.length}**: ${list(fs)}.`;
        return { diagram: { ...base, fix: 'if i == N/i : c = c+1', fixSay }, result: `${N} has ${fs.length} factors` };
      }
      const footerSay = square
        ? `return c gives **${buggy}**, but ${N} really has ${fs.length} factors (${list(fs)}): √${N} = ${isqrt(N)} was counted twice. The next steps fix this.`
        : `No more rounds. return c gives **${buggy}**: ${N} has ${buggy} factors (${list(fs)}), found in only ${rounds} loop round${rounds === 1 ? '' : 's'}.`;
      return { diagram: { ...base, footer: `return c;  → ${buggy}`, footerSay }, result: `return c → ${buggy}${square ? ` (really ${fs.length})` : ''}` };
    },
  };
}

// ---------- class 3: logs, ranges, sums ----------

function ladderRecipe(base0: number, target0: number): Recipe {
  return {
    kind: 'rebuild',
    inputs: [
      { id: 'base', name: 'base', value: base0, min: 2, max: 10 },
      { id: 'target', name: 'N', value: target0, min: 2, max: 1000 },
    ],
    build(notes, { base, target }) {
      if (notes.type !== 'power-ladder') throw new Error('power-ladder expected');
      let k = 0;
      let v = 1;
      while (v < target) { v *= base; k++; }
      const sub = String(base).replace(/\d/g, (c) => '₀₁₂₃₄₅₆₇₈₉'[Number(c)] ?? c);
      return { diagram: { ...notes, base, target }, result: v === target ? `log${sub}(${target}) = ${k}` : `log${sub}(${target}) ≈ ${k - 1}.something` };
    },
  };
}

function rangeRecipe(closed: boolean): Recipe {
  return {
    kind: 'rebuild',
    // moving a moves b with it (same width), so a = 20 works without first raising b
    adjust: (v, changed, before) => {
      const a = v.a as number;
      const b = v.b as number;
      const bad = closed ? b < a : b <= a;
      if (changed === 'a' && (bad || b - a > 8)) return { ...v, b: a + Math.max(closed ? 0 : 1, (before.b as number) - (before.a as number)) };
      return v;
    },
    inputs: [
      { id: 'a', name: 'a', value: 3, min: 0, max: 990 },
      { id: 'b', name: 'b', value: 7, min: 0, max: 999 },
    ],
    build(notes, { a, b }) {
      const d = notes as NumberLineDiagram;
      if (b - a > 8) return { error: `b − a = ${b - a}: only ranges up to 8 apart fit on the line (try b up to ${a + 8}).` };
      if (closed ? b < a : b <= a) return { error: `b must be ${closed ? 'at least' : 'bigger than'} a.` };
      const items = Array.from({ length: b - a + 3 }, (_, k) => ({ label: String(a - 1 + k) }));
      const last = b - a + 1;
      const count = closed ? b - a + 1 : b - a;
      const inside = Array.from({ length: count }, (_, k) => a + k);
      const all = items.map((_, k) => `item:${k}`);
      const script = closed
        ? [
            { show: all, say: `The numbers from ${a - 1} to ${b + 1} on a line.` },
            { show: ['bracket', 'band'], say: `[${a} ${b}]: square brackets mean **both ${a} and ${b} are included**.` },
            { show: [], say: `Count them: ${list(inside)} → ${count} number${count === 1 ? '' : 's'}. The formula agrees: ${b} − ${a} + 1 = **${count}**.` },
          ]
        : [
            { show: [...all, 'bracket', 'band'], say: `[${a}..${b}): the square bracket includes ${a}, the round bracket **leaves ${b} out**.` },
            { show: [], say: `Count: ${list(inside)} → ${count} number${count === 1 ? '' : 's'}. The formula: ${b} − ${a} = **${count}**, no +1.` },
          ];
      const diagram: NumberLineDiagram = {
        ...d,
        items,
        highlightRange: [1, closed ? last : last - 1],
        bracket: { from: 1, to: last, left: '[', right: closed ? ']' : ')' },
        script,
      };
      return { diagram, result: `${closed ? `[${a}..${b}]` : `[${a}..${b})`} has ${count} number${count === 1 ? '' : 's'}` };
    },
  };
}

// ---------- class 6.5: N!, nCr, perfect squares ----------

const factRow: Recipe = {
  kind: 'row',
  inputs: [{ id: 'N', name: 'N', value: 4, min: 0, max: 12 }],
  build(notes, { N }) {
    const f = factorial(N);
    const product = N <= 1 ? String(f) : N <= 6 ? `${Array.from({ length: N }, (_, k) => k + 1).join('*')} = ${f}` : `1*2*…*${N} = ${f}`;
    const say = N === 0 ? 'Your N: 0! = **1**, the special case from the notes.' : N === 1 ? 'Your N: 1! = **1**.' : `Your N: ${N}! multiplies every number from 1 to ${N}: **${f}**.`;
    return { diagram: withRow(notes, { cells: [`${N}!`, product], say }), result: `${N}! = ${f}` };
  },
};

const ncrRow: Recipe = {
  kind: 'row',
  // lowering N below R brings R down with it
  adjust: (v, changed) => (changed === 'N' && (v.R as number) > (v.N as number) ? { ...v, R: v.N as number } : v),
  inputs: [
    { id: 'N', name: 'N', value: 5, min: 0, max: 12 },
    { id: 'R', name: 'R', value: 2, min: 0, max: 12 },
  ],
  build(notes, { N, R }) {
    if (R > N) return { error: `R = ${R} is bigger than N = ${N}: nCr needs 0 ≤ R ≤ N.` };
    const v = factorial(N) / (factorial(N - R) * factorial(R));
    const say = `Your numbers: ${N}! = ${factorial(N)}, ${N - R}! = ${factorial(N - R)}, ${R}! = ${factorial(R)} → ${factorial(N)} / (${factorial(N - R)} × ${factorial(R)}) = **${v}**.`;
    return { diagram: withRow(notes, { cells: [String(N), String(R), `${N}C${R}`, String(v)], say }), result: `${N}C${R} = ${v}` };
  },
};

const squareRow: Recipe = {
  kind: 'row',
  inputs: [{ id: 'N', name: 'N', value: 25, min: 1, max: 1000000 }],
  build(notes, { N }) {
    const r = isqrt(N);
    const yes = r * r === N;
    const say = yes ? `Your N: ${N} = ${r} × ${r} → **true**.` : `Your N: ${r} × ${r} = ${r * r} < ${N} < ${(r + 1) * (r + 1)} = ${r + 1} × ${r + 1} → **false**.`;
    return { diagram: withRow(notes, { cells: [String(N), yes ? 'return true' : 'return false'], status: yes ? 'ok' : 'error', say }), result: `isPerfect(${N}) → ${yes}` };
  },
};

const squareScan: Recipe = {
  kind: 'rebuild',
  inputs: [{ id: 'N', name: 'N', value: 24, min: 1, max: 225 }],
  build(notes, { N }) {
    const t = trace(notes);
    const rows: TraceRow[] = [];
    let i = 1;
    for (; i * i < N; i++) rows.push({ cells: [String(i), String(i * i), 'No'], say: `${i} × ${i} = ${i * i} ≠ ${N}.` });
    const yes = i * i === N;
    rows.push(yes
      ? { cells: [String(i), String(i * i), `${i}*${i} == ${N} → True`], status: 'ok', say: `${i} × ${i} = **${N}**: ${N} is a perfect square → **true**.` }
      : { cells: [String(i), String(i * i), `${i * i} > ${N} → False`], status: 'error', markCell: 2, say: `${i} × ${i} = **${i * i} > ${N}**: every larger i is bigger too, so stop: **false**.` });
    const { footer: _f, footerSay: _fs, narration: _n, ...rest } = t;
    void _f; void _fs; void _n;
    return { diagram: { ...rest, columns: ['i', 'i*i', `N = ${N}`], rows }, result: `${N} → ${yes ? 'true' : 'false'} after ${i} tr${i === 1 ? 'y' : 'ies'}` };
  },
};

// ---------- class 8: digits ----------

const DIGITS_MAX = 999999999;

const extractRow: Recipe = {
  kind: 'row',
  inputs: [{ id: 'N', name: 'N', value: 198, min: 0, max: DIGITS_MAX }],
  build(notes, { N }) {
    const d = N % 10;
    return { diagram: withRow(notes, { cells: [String(N), `${N} % 10`, String(d)], say: `Your N: ${N} = ${div(N, 10)} × 10 + **${d}**; remainder is **${d}**.` }), result: `${N} % 10 = ${d}` };
  },
};

const removeRow: Recipe = {
  kind: 'row',
  inputs: [{ id: 'N', name: 'N', value: 198, min: 0, max: DIGITS_MAX }],
  build(notes, { N }) {
    const q = div(N, 10);
    return { diagram: withRow(notes, { cells: [String(N), `${N} / 10`, String(q)], say: `Your N: drop the ${N % 10}: **${q}** remains.` }), result: `${N} / 10 = ${q}` };
  },
};

const addRow: Recipe = {
  kind: 'row',
  inputs: [
    { id: 'N', name: 'N', value: 198, min: 0, max: 99999999 },
    { id: 'd', name: 'd', value: 6, min: 0, max: 9 },
  ],
  build(notes, { N, d }) {
    const v = N * 10 + d;
    return { diagram: withRow(notes, { cells: [String(N), String(d), String(v)], say: `Your numbers: ${N} × 10 = ${N * 10}; +${d} → **${v}**.` }), result: `${N}*10 + ${d} = ${v}` };
  },
};

const quiz: Recipe = {
  kind: 'rebuild',
  inputs: [
    { id: 'N', name: 'N', value: 7890, min: 0, max: 99999999 },
    { id: 'd', name: 'd', value: 3, min: 0, max: 9 },
  ],
  build(notes, { N, d }) {
    const t = trace(notes);
    const { narration: _n, ...rest } = t;
    void _n;
    const rows: TraceRow[] = [
      { cells: [`${N} % 10`, String(N % 10)], say: `${N} % 10 = **${N % 10}** (ones digit).` },
      { cells: [`${N} / 10`, String(div(N, 10))], say: `${N} / 10 = **${div(N, 10)}** (drop ${N % 10}).` },
      { cells: [`${N}*10 + ${d}`, String(N * 10 + d)], say: `${N} × 10 + ${d} = **${N * 10 + d}**.` },
    ];
    return { diagram: { ...rest, rows }, result: `${N % 10}, ${div(N, 10)}, ${N * 10 + d}` };
  },
};

const countDigits: Recipe = {
  kind: 'rebuild',
  inputs: [{ id: 'N', name: 'N', value: 6432, min: 1, max: DIGITS_MAX }],
  build(notes, { N }) {
    const t = trace(notes);
    const rows: TraceRow[] = [];
    let c = 0;
    for (let n = N; n > 0; n = div(n, 10)) {
      c++;
      const next = div(n, 10);
      rows.push({ cells: [String(n), String(c), String(next)], say: `Iteration ${c}: last digit ${n % 10} peeled, c = **${c}**.${next === 0 ? ' N = 0 → stop.' : ''}`, ...(next === 0 ? { status: 'ok' as const } : {}) });
    }
    const { narration: _n, ...rest } = t;
    void _n;
    return { diagram: { ...rest, rows, footer: `return ${c}`, footerSay: `${N} has **${c}** digit${c === 1 ? '' : 's'}.` }, result: `count(${N}) = ${c}` };
  },
};

const reverseRun: Recipe = {
  kind: 'rebuild',
  // r must stay inside an int: 8 digits always fit
  inputs: [{ id: 'N', name: 'N', value: 6432, min: 1, max: 99999999 }],
  build(notes, { N }) {
    const t = trace(notes);
    const rows: TraceRow[] = [];
    let r = 0;
    for (let n = N; n > 0; n = div(n, 10)) {
      const d = n % 10;
      const before = r;
      r = r * 10 + d;
      const next = div(n, 10);
      rows.push({ cells: [String(n), String(d), String(r), String(next)], say: `r = ${before}×10+${d} = **${r}**.${next === 0 ? ' N=0 → stop.' : ''}`, ...(next === 0 ? { status: 'ok' as const } : {}) });
    }
    if (r > INT_MAX) return tooBig('N', N, 99999999, 'for an int');
    const { narration: _n, ...rest } = t;
    void _n;
    return { diagram: { ...rest, rows, footer: `return r = ${r}`, footerSay: `reverse(${N}) = **${r}**.` }, result: `reverse(${N}) = ${r}` };
  },
};

const sumTillSingle: Recipe = {
  kind: 'row',
  inputs: [{ id: 'N', name: 'N', value: 198, min: 0, max: DIGITS_MAX }],
  build(notes, { N }) {
    const sums = digitRounds(N);
    const result = sums.length ? (sums[sums.length - 1] as number) : N;
    if (sums.length > 3) return { error: `${N} needs ${sums.length} rounds; the table has room for 3.` };
    const cells = [String(N), ...[0, 1, 2].map((k) => (sums[k] === undefined ? '-' : String(sums[k]))), String(result)];
    const say = sums.length === 0 ? `Your N: ${N} → **${N}** (no loop needed).` : `Your N: ${[N, ...sums.slice(0, -1)].join(' → ')} → **${result}**.`;
    return { diagram: withRow(notes, { cells, say }), result: `sumTillSingle(${N}) = ${result}` };
  },
};

// ---------- the registry: "lessonId/stepId" → recipe ----------
// (factor-scan, factor-pairs and pair-sum steps are not here: tryIt.ts already varies their n)

export const RECIPES: Record<string, Recipe> = {
  'class-00/primes-1': primes,
  'class-00/gcd-2': gcdRecipe(10, 20),
  'class-00/gcd-3': gcdRecipe(18, 24),
  'class-00/gcd-4': gcdRecipe(17, 21),
  'class-00/gcd-5': gcdRecipe(15, 22),
  'class-00/gcd-6': gcdRecipe(17, 18),
  'class-00/gcd-7': gcdRecipe(20, 21),
  'class-01/opt-5': dryRunRecipe(15, false),
  'class-01/opt-7': dryRunRecipe(16, true),
  'class-03/log-2': ladderRecipe(2, 64),
  'class-03/log-3': ladderRecipe(2, 10),
  'class-03/range-1': rangeRecipe(true),
  'class-03/range-2': rangeRecipe(false),
  'class-06-5/fact-def': factRow,
  'class-06-5/ncr-def': ncrRow,
  'class-06-5/ps-q': squareRow,
  'class-06-5/ps-approach': squareScan,
  'class-08/prim-extract': extractRow,
  'class-08/prim-remove': removeRow,
  'class-08/prim-add': addRow,
  'class-08/prim-quiz': quiz,
  'class-08/cd-dryrun': countDigits,
  'class-08/rev-dryrun': reverseRun,
  'class-08/std-examples': sumTillSingle,
};

export function recipeFor(lessonId: string | undefined, step: Step | undefined): Recipe | null {
  if (!lessonId || !step || step.code) return null;
  return RECIPES[`${lessonId}/${step.id}`] ?? null;
}

export const notesValues = (r: Recipe): OwnValues => Object.fromEntries(r.inputs.map((i) => [i.id, i.value]));

/** The student's copy of the step, or an error to show (the step itself is never changed). */
export function buildOwn(r: Recipe, step: Step, values: OwnValues): { step: Step; result: string } | { error: string } {
  const v = { ...notesValues(r), ...values };
  for (const input of r.inputs) {
    const x = v[input.id] as number;
    if (!Number.isInteger(x) || x < input.min) return { error: `${input.name} must be a whole number from ${input.min}.` };
    if (x > input.max) return tooBig(input.name, x, input.max);
  }
  const built = r.build(step.diagram, v as unknown as In);
  if ('error' in built) return built;
  return { step: { ...step, diagram: built.diagram }, result: built.result };
}

/** The changed values (only those that differ from the notes) after the student sets one input. */
export function changeOne(r: Recipe, values: OwnValues, id: string, value: number): OwnValues {
  const base = notesValues(r);
  const before = { ...base, ...values };
  const wanted = r.adjust ? r.adjust({ ...before, [id]: value }, id, before) : { ...before, [id]: value };
  const next: OwnValues = {};
  for (const i of r.inputs) if (wanted[i.id] !== base[i.id]) next[i.id] = wanted[i.id] as number;
  return next;
}
