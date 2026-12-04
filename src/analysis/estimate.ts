// Code the playground can't run yet (docs/ROBUSTNESS.md "Unsupported features: still useful, never
// confusing"): name the feature up front ("`unordered_set` isn't supported yet: it comes with v4
// (STL)") instead of a parser message, and still estimate time and extra space from READING the
// code with the cost model (labelled "from reading the code only, not run"). Only simple shapes are
// estimated (counted loops up to a size, range-for, doubling / halving loops, STL calls inside);
// anything else gives no estimate rather than a guess.

import { add, cxEqual, formatCx, logOf, mul, ONE, power, type Cx } from './cx';
import { blockEnd } from '../lib/explain/rough';

export interface UnsupportedFeature {
  /** "unordered_set" */
  feature: string;
  /** "v4 (STL)" */
  version: string;
  line: number;
}

const FEATURES: { re: RegExp; feature: string; version: string }[] = [
  { re: /\bunordered_set\s*</, feature: 'unordered_set', version: 'v4 (STL)' },
  { re: /\bunordered_map\s*</, feature: 'unordered_map', version: 'v4 (STL)' },
  { re: /\bpriority_queue\s*</, feature: 'priority_queue', version: 'v6 (stacks, queues, heaps)' },
  { re: /\bvector\s*</, feature: 'vector', version: 'v4 (STL)' },
  { re: /\bmap\s*</, feature: 'map', version: 'v4 (STL)' },
  { re: /\bset\s*</, feature: 'set', version: 'v4 (STL)' },
  { re: /\bpair\s*</, feature: 'pair', version: 'v4 (STL)' },
  { re: /\bstack\s*</, feature: 'stack', version: 'v6 (stacks, queues, heaps)' },
  { re: /\bqueue\s*</, feature: 'queue', version: 'v6 (stacks, queues, heaps)' },
  { re: /\bdeque\s*</, feature: 'deque', version: 'v6 (stacks, queues, heaps)' },
  { re: /\bsort\s*\(/, feature: 'sort', version: 'v4 (STL)' },
  { re: /\bstring\b/, feature: 'string', version: 'v3 (strings)' },
  { re: /\bstruct\b/, feature: 'struct', version: 'v5 (structs and pointers)' },
  { re: /\bclass\s+\w+/, feature: 'classes', version: 'a later version' },
  { re: /\w\s*\*\s*\w+\s*[=;,)]|->/, feature: 'pointers', version: 'v5 (structs and pointers)' },
];

/** The first feature the playground can't run, by where it appears in the code. */
export function detectUnsupported(source: string): UnsupportedFeature | null {
  const lines = source.split('\n').map((l) => l.replace(/\/\/.*$/, ''));
  for (let k = 0; k < lines.length; k++) {
    const text = lines[k] as string;
    if (/^\s*#/.test(text)) continue;
    for (const f of FEATURES) if (f.re.test(text)) return { feature: f.feature, version: f.version, line: k + 1 };
  }
  return null;
}

export function unsupportedText(f: UnsupportedFeature): string {
  return `\`${f.feature}\` isn't supported in the playground yet: it comes with ${f.version}. I can't run or animate this code, but here is what I can tell from reading it.`;
}

export interface Estimate {
  function: string;
  /** "O(N) average (O(N²) worst case with many hash collisions)" */
  time: string;
  /** "O(N): seen can hold all N values" */
  space: string;
  reasons: string[];
  /** Always shown with the estimate. */
  label: string;
}

export const ESTIMATE_LABEL = 'from reading the code only, not run';

const N = power('N');
const LOGN = logOf('N');

type Cost = { avg: Cx; worst: Cx };
const c1: Cost = { avg: ONE, worst: ONE };
const maxCost = (a: Cost, b: Cost): Cost => ({ avg: add(a.avg, b.avg), worst: add(a.worst, b.worst) });
const times = (k: Cx, c: Cost): Cost => ({ avg: mul(k, c.avg), worst: mul(k, c.worst) });

interface Fn {
  name: string;
  params: string[];
  from: number;
  to: number;
}

function functionsOf(lines: readonly string[]): Fn[] {
  const out: Fn[] = [];
  lines.forEach((text, k) => {
    const m = /^\s*(?:[\w:<>,*&]+\s+)+?(\w+)\s*\(([^)]*)\)\s*\{?\s*$/.exec(text);
    if (!m || ['if', 'for', 'while', 'switch', 'return'].includes(m[1] as string)) return;
    const end = blockEnd(lines, k);
    const params = (m[2] as string)
      .split(',')
      .map((p) => /(\w+)\s*(\[\s*\])?\s*$/.exec(p.trim())?.[1])
      .filter((p): p is string => Boolean(p));
    out.push({ name: m[1] as string, params, from: k, to: end });
  });
  return out;
}

/** How many times a loop header runs its body, in terms of N (null: a shape this can't read). */
function loopCount(header: string, sizes: Set<string>): { count: Cx; text: string } | null {
  const h = header.replace(/\s+/g, ' ');
  if (/^for\s*\(\s*(?:const\s+)?[\w:<>]+\s*&?\s*\w+\s*:\s*\w+\s*\)/.test(h)) return { count: N, text: 'each element once' };
  const sizeLike = (x: string) => /\.\s*(size|length)\s*\(\s*\)$/.test(x.trim()) || sizes.has(x.trim()) || /^[nN]\s*[-+]\s*\d+$/.test(x.trim());
  let m = /^for\s*\(\s*(?:\w+\s+)?(\w+)\s*=\s*([^;]+);\s*\1\s*(<|<=)\s*([^;]+);\s*(\+\+\1|\1\+\+|\1\s*\+=\s*1|\1\s*=\s*\1\s*\+\s*1)\s*\)/.exec(h);
  if (m) {
    const bound = (m[4] as string).trim();
    if (/^\d+$/.test(bound)) return { count: ONE, text: `a fixed ${bound} rounds` };
    if (sizeLike(bound)) return { count: N, text: `up to ${bound}` };
    return null;
  }
  m = /^for\s*\(\s*(?:\w+\s+)?(\w+)\s*=\s*([^;]+);\s*\1\s*(<|<=)\s*([^;]+);\s*(\1\s*\*=\s*2|\1\s*=\s*\1\s*\*\s*2)\s*\)/.exec(h);
  if (m && sizeLike((m[4] as string).trim())) return { count: LOGN, text: 'doubling up to the size' };
  m = /^for\s*\(\s*(?:\w+\s+)?(\w+)\s*=\s*([^;]+);\s*\1\s*(>|>=)\s*([^;]+);\s*(\1\s*\/=\s*2|\1\s*=\s*\1\s*\/\s*2)\s*\)/.exec(h);
  if (m) return { count: LOGN, text: 'halving' };
  return null;
}

/** The cost of the STL operations written on one line (average and worst). */
function lineCost(text: string, containers: Map<string, string>): { cost: Cost; inserts: string[] } {
  let cost = c1;
  const inserts: string[] = [];
  for (const [name, kind] of containers) {
    const ops = [...text.matchAll(new RegExp(`\\b${name}\\s*(?:\\.\\s*(\\w+)\\s*\\(|\\[)`, 'g'))];
    for (const op of ops) {
      const method = op[1] ?? '[]';
      if (['insert', 'push_back', 'emplace', 'emplace_back', 'push', '[]'].includes(method)) inserts.push(name);
      if (kind.startsWith('unordered_')) {
        if (['insert', 'count', 'find', 'erase', 'emplace', '[]', 'contains'].includes(method)) cost = maxCost(cost, { avg: ONE, worst: N });
      } else if (kind === 'set' || kind === 'map') {
        if (['insert', 'count', 'find', 'erase', 'emplace', '[]', 'lower_bound', 'upper_bound'].includes(method)) cost = maxCost(cost, { avg: LOGN, worst: LOGN });
      }
    }
  }
  if (/\bsort\s*\(/.test(text)) cost = maxCost(cost, { avg: mul(N, LOGN), worst: mul(N, LOGN) });
  return { cost, inserts: inserts.filter((n) => !/\[/.test(n)) };
}

/** Time and extra space read from the code, for the function the analysis would focus on. */
export function estimateFromReading(source: string): Estimate | null {
  const lines = source.split('\n').map((l) => l.replace(/\/\/.*$/, ''));
  const fns = functionsOf(lines);
  const focus = fns.find((f) => f.name !== 'main' && lines.slice(f.from, f.to + 1).some((l) => /\b(for|while)\s*\(/.test(l))) ?? fns.find((f) => f.name !== 'main') ?? fns[0];
  if (!focus) return null;
  const sizes = new Set(focus.params.filter((p) => /^(n|N|m|M|size|len|length|sz)$/.test(p)));
  const containers = new Map<string, string>();
  for (let k = focus.from + 1; k <= focus.to; k++) {
    const m = /\b(unordered_set|unordered_map|set|map|vector|stack|queue|deque|priority_queue)\s*<[^;()]*>\s+(\w+)/.exec(lines[k] ?? '');
    if (m) containers.set(m[2] as string, m[1] as string);
  }
  const reasons: string[] = [];
  const grows = new Map<string, Cx>();
  // walk the body: each loop multiplies its body's cost; a while loop of unknown shape → no estimate
  const walk = (from: number, to: number, outer: Cx): Cost | null => {
    let total: Cost = { avg: ONE, worst: ONE };
    for (let k = from; k <= to; k++) {
      const text = lines[k] ?? '';
      const loop = /^\s*(for|while)\s*\((.*)\)\s*\{?\s*$/.exec(text) ?? /^\s*(for|while)\s*\((.*)\)/.exec(text);
      if (loop) {
        if (loop[1] === 'while') return null;
        const header = text.trim().replace(/\s*\{\s*$/, '');
        const c = loopCount(header, sizes);
        if (!c) return null;
        const end = blockEnd(lines, k);
        const body = walk(k + 1, end, mul(outer, c.count));
        if (!body) return null;
        reasons.push(`Line ${k + 1}: a loop ${c.text} → ${formatCx(c.count)} rounds`);
        total = maxCost(total, times(c.count, body));
        k = end;
        continue;
      }
      const { cost, inserts } = lineCost(text, containers);
      if (!cxEqual(cost.avg, ONE) || !cxEqual(cost.worst, ONE)) reasons.push(`Line ${k + 1}: ${[...containers.keys()].filter((n) => text.includes(n)).join(', ') || 'a library call'}: ${formatCx(cost.avg)}${cxEqual(cost.avg, cost.worst) ? '' : ` on average, ${formatCx(cost.worst)} in the worst case`} each time`);
      for (const n of inserts) grows.set(n, add(grows.get(n) ?? [], outer));
      total = maxCost(total, cost);
    }
    return total;
  };
  const cost = walk(focus.from + 1, focus.to, ONE);
  if (!cost) return null;
  const avg = cost.avg;
  const worst = cost.worst;
  const hashy = [...containers.values()].some((k) => k.startsWith('unordered_'));
  const time = cxEqual(avg, worst) ? formatCx(avg) : `${formatCx(avg)} average (${formatCx(worst)} worst case${hashy ? ' with many hash collisions' : ''})`;
  const growing = [...grows.entries()].filter(([, c]) => !cxEqual(c, ONE));
  const space = growing.length
    ? `${formatCx(growing.map(([, c]) => c).reduce((a, b) => add(a, b)))}: ${growing.map(([n, c]) => `${n} can hold ${cxEqual(c, N) ? 'all N values' : `up to ${formatCx(c).slice(2, -1)} values`}`).join(', ')}`
    : 'O(1): nothing it creates grows with N';
  return { function: focus.name, time, space, reasons, label: ESTIMATE_LABEL };
}
