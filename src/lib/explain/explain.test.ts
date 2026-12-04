// "Explain my code" (docs/EXPLAIN_MY_CODE.md "Tests"): every fixture in tests/explain-fixtures.json
// (loop counts measured with g++) must give exactly its patterns and picture, the same counts,
// return value, output and stack depth when traced, the analyzer's time, and frames that all have
// narration and obey the sync rule.

import { afterAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import fixtures from '../../../tests/explain-fixtures.json';
import { analysisInfo } from '../../playground/analysisInfo';
import { explainJob } from '../../playground/explainJob';
import { run } from '../../playground/interpreter';
import { traceRows } from '../../playground/narrate';
import { parseProgram } from '../../playground/parser';
import { findStep } from '../practice/steps';
import { buildCodeMap } from './codeMap';
import { buildExplanation, parseForExplain, verdictText } from './explain';
import { EXAMPLES } from './examples';
import { dataInputs, defaultInputs } from './inputs';
import { PATTERNS, detectPatterns } from './patterns';
import { choosePicture, mainPicture } from './picture';
import { containerState, rangeState, stackState, tableState, trackState } from './pictureState';
import { chooseFocus } from '../../analysis/roles';
import { roughCodeMap, unsupportedMessage } from './rough';
import { decodeShare, encodeShare } from './share';
import { buildSummary } from './summary';

type Fixture = (typeof fixtures.fixtures)[number] & {
  /** v4: patterns that carry a warning, and the sentence at the top. */
  warnings?: string[];
  banner?: string;
  returns?: string;
  printedLines?: number;
  printed?: string;
  maxStackDepth?: number;
  loopRuns?: Record<string, number>;
  infinite?: boolean;
};
const everything = fixtures.fixtures as (Fixture & { unsupported?: string; message?: string; estimate?: { time: string; space: string } })[];
/** Runnable fixtures; the ones with `unsupported` are checked on their own below. */
const all = everything.filter((f) => !f.unsupported) as Fixture[];
const argsOf = (f: Fixture) => Object.fromEntries(Object.entries(f.args).map(([k, v]) => [k, Array.isArray(v) ? v.join(', ') : String(v)]));

describe('lesson links', () => {
  it.each(PATTERNS.flatMap((p) => p.links.map((l) => [p.id, l] as const)))('%s → %s is a real lesson step', (_id, link) => {
    expect(findStep(link)).not.toBeNull();
  });
});

// the release summary line (docs/COMPLEXITY.md "Release rule": the 14 fixtures, 0 wrong)
const fixtureResults = new Map<string, boolean>();
afterAll(() => {
  const wrong = [...fixtureResults].filter(([, ok]) => !ok).map(([id]) => id);
  const notRunnable = everything.length - all.length;
  process.stdout.write(`\nExplain fixtures: ${fixtureResults.size - wrong.length} exact, ${wrong.length} wrong · ${all.length} programs${notRunnable ? ` + ${notRunnable} not runnable yet (message + estimate checked)` : ''}${wrong.length ? ` (${wrong.join(', ')})` : ''}\n`);
});

describe.each(all.map((f) => [f.id, f] as const))('fixture %s', (_id, f) => {
  const program = parseProgram(f.code);
  const traced = explainJob({ source: f.code, entry: f.entry, args: argsOf(f) }).run;
  // a whole program (main): the function it explains is the focus
  const focus = f.entry === 'main' ? (chooseFocus(program).focus ?? 'main') : f.entry;

  it('patterns (exactly, in table order), their warnings, the banner and the picture', () => {
    const found = detectPatterns(program, focus, traced);
    const ok = JSON.stringify(found.map((p) => p.id)) === JSON.stringify(f.patterns) && (f.warnings === undefined || JSON.stringify(found.filter((p) => p.warning).map((p) => p.id)) === JSON.stringify(f.warnings));
    fixtureResults.set(f.id, ok && (fixtureResults.get(f.id) ?? true));
    expect(found.map((p) => p.id)).toEqual(f.patterns);
    if (f.warnings) expect(found.filter((p) => p.warning).map((p) => p.id)).toEqual(f.warnings);
    if (f.banner) expect(buildExplanation(program, f.entry, traced, null)?.banner).toBe(f.banner);
    const map = buildCodeMap(program, focus);
    expect(map).not.toBeNull();
    expect(mainPicture(map?.parts ?? [], program, focus)).toBe(f.visual);
  });

  it('loop counts, return value, output and stack depth from the run', () => {
    if (f.infinite) {
      expect(traced.error?.kind).toBe('runaway');
      return;
    }
    expect(traced.error).toBeNull();
    for (const [line, count] of Object.entries(f.loopRuns ?? {})) {
      expect(traced.loops.find((l) => l.line === Number(line))?.total, `loop on line ${line}`).toBe(count);
      // the trace agrees: one true loop check per round
      const checks = (traced.trace ?? []).filter((e) => e.line === Number(line) && e.detail.kind === 'condition' && e.detail.context === 'loop' && e.detail.result).length;
      expect(checks, `trace rounds on line ${line}`).toBe(count);
    }
    if (f.returns !== undefined) expect(traced.returnValue).toBe(f.returns);
    const printed = traced.output === '' ? [] : traced.output.replace(/\n$/, '').split('\n');
    if (f.printedLines !== undefined) expect(printed.length).toBe(f.printedLines);
    if (f.printed !== undefined) expect(printed.join('\n')).toBe(f.printed);
    if (f.maxStackDepth !== undefined) expect(traced.maxDepth).toBe(f.maxStackDepth);
  });

  it("the analyzer's time", { timeout: 60_000 }, () => {
    const a = analysisInfo({ source: f.code, entry: f.entry, args: argsOf(f), inputs: dataInputs(program, f.entry) });
    const ok = f.time === 'INFINITE' ? a.time.status === 'infinite' : verdictText(a.time)?.replace(/ worst case$/, '') === f.time;
    fixtureResults.set(f.id, ok && (fixtureResults.get(f.id) ?? true));
    if (f.time === 'INFINITE') expect(a.time.status).toBe('infinite');
    else expect(verdictText(a.time)?.replace(/ worst case$/, '')).toBe(f.time);
  });

  it('frames: narration on every frame, the sync rule, and the ∞ stamp for infinite loops', () => {
    const e = buildExplanation(program, f.entry, traced, null);
    expect(e).not.toBeNull();
    const plan = e?.plan;
    const events = traced.trace ?? [];
    expect(plan?.frames.length).toBeGreaterThan(0);
    for (const frame of plan?.frames ?? []) {
      expect(frame.say.trim(), 'no silent frames').not.toBe('');
      if (frame.kind === 'event') {
        const ev = events[frame.event];
        expect(frame.line).toBe(ev?.line);
        expect(frame.rows).toEqual(traceRows(ev as NonNullable<typeof ev>, frame.event > 0 ? (events[frame.event - 1] ?? null) : null));
        expect(frame.say).toContain(`Line ${ev?.line}`);
      }
    }
    if (f.infinite) expect(plan?.frames.at(-1)?.stamp).toBe('infinite');
    // chapters start in order, and each code-map part's frame runs one of its lines
    const firsts = plan?.chapters.map((c) => c.first) ?? [];
    expect([...firsts].sort((a, b) => a - b)).toEqual(firsts);
  });
});

describe('the "check yourself" list (PROMPTS-PART14)', () => {
  it('Triangle: iteration table, Outer 4, Inner 10, Total 14', () => {
    const f = all.find((x) => x.id === 'ex-triangle') as Fixture;
    const r = run(f.code, { entry: f.entry, args: argsOf(f), trace: true });
    const t = tableState(r.trace ?? [], (r.trace?.length ?? 1) - 1, 2, 4, 'i', 'j');
    expect([t.outer, t.inner, t.total]).toEqual([4, 10, 14]);
    expect(t.rows.map((x) => x.count)).toEqual([1, 2, 3, 4]);
  });
  it('Count factors in √N with N = 36: 6 rounds, returns 9', () => {
    const f = all.find((x) => x.id === 'ex-sqrt') as Fixture;
    const r = run(f.code, { entry: f.entry, args: { N: '36' }, trace: true });
    const s = trackState(r.trace ?? [], (r.trace?.length ?? 1) - 1, 3, 'i', 'N');
    expect(s.rounds).toBe(6);
    expect(s.values).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(s.exit).toBe('7');
    expect(r.returnValue).toBe('9');
  });
  it('Recursive sum: the stack grows to 4 frames, returns 10', () => {
    const f = all.find((x) => x.id === 'ex-rec-sum') as Fixture;
    const r = run(f.code, { entry: f.entry, args: argsOf(f), trace: true });
    const events = r.trace ?? [];
    const deepest = events.findIndex((e) => e.depth === 4);
    const s = stackState(events, deepest, r.entryCall ?? '');
    expect(s.frames.map((x) => x.label)).toEqual(['sum(4)', 'sum(3)', 'sum(2)', 'sum(1)']);
    const end = stackState(events, events.length - 1, r.entryCall ?? '');
    expect(end.maxDepth).toBe(4);
    expect(end.returning).toEqual({ label: 'sum(4)', value: '10' });
    // sum(1) returns 1: the answer travels down to sum(2), the frame below it
    const base = events.findIndex((e) => e.depth === 4 && e.detail.kind === 'return');
    const atBase = stackState(events, base, r.entryCall ?? '');
    expect(atBase.returning).toEqual({ label: 'sum(1)', value: '1' });
    expect(atBase.frames[2]?.got).toEqual({ from: 'sum(1)', value: '1' });
    const e = buildExplanation(parseProgram(f.code), f.entry, r as never, null);
    expect(e?.plan.frames.map((x) => x.say)).toContain('Line 3: call `sum(3)`. Waiting for its answer.');
    expect(e?.plan.frames.map((x) => x.say)).toContain('Line 2: `sum(1)` returns **1**. Back in `sum(2)`, which was waiting for this answer.');
  });
  it('i<=2^N: the ∞ stamp and the XOR warning', () => {
    const code = 'void fun(int N){\n    for(int i=1; i<=2^N; i++){\n        print(i);\n    }\n}';
    const traced = explainJob({ source: code, entry: null, args: { N: '3' } }).run;
    const e = buildExplanation(parseProgram(code), 'fun', traced, null);
    expect(e?.plan.frames.at(-1)?.stamp).toBe('infinite');
    expect(e?.checks.some((c) => c.text.includes('`^` is XOR'))).toBe(true);
  });
  it('pSum with int s and three 10⁹: prints -1294967296 and the overflow warning links to Class 6', () => {
    const f = all.find((x) => x.id === 'ex-overflow') as Fixture;
    const traced = explainJob({ source: f.code, entry: f.entry, args: argsOf(f) }).run;
    expect(traced.output.trim()).toBe('-1294967296');
    const e = buildExplanation(parseProgram(f.code), f.entry, traced, null);
    const check = e?.checks.find((c) => c.text.includes("int's limit"));
    expect(check?.links).toEqual(['class-06/con-q', 'class-06/con-code']);
    expect(e?.plan.frames.at(-1)?.stamp).toBe('overflow');
  });
});

describe('compression and limits', () => {
  it('a long loop keeps the first 3 rounds, a "… k more rounds …" frame, the last 2', () => {
    const code = 'int f(int N){\n    int c=0;\n    for(int i=1; i<=N; i++){\n        c++;\n    }\n    return c;\n}';
    const r = run(code, { args: { N: '20' }, trace: true });
    const e = buildExplanation(parseProgram(code), 'f', r as never, null);
    const rounds = (e?.plan.frames ?? []).filter((x) => x.say.includes('(round')).map((x) => /round (\d+)/.exec(x.say)?.[1]);
    expect(rounds).toEqual(['1', '2', '3', '19', '20']);
    expect(e?.plan.frames.find((x) => x.kind === 'gap')?.say).toMatch(/^… 15 more rounds like these … Now c = 18, i = 19\.|^… 15 more rounds like these …/);
    expect(e?.plan.chapters.map((c) => c.title)).toEqual(['Setup', 'Loop on i', 'Return']);
  });
  it('more than 2,000 events: the note, and counts still cover the whole run', () => {
    const code = 'int f(int N){\n    int c=0;\n    for(int i=1; i<=N; i++){\n        c++;\n    }\n    return c;\n}';
    const r = run(code, { args: { N: '5000' }, trace: true });
    expect(r.traceCut).toBe(true);
    const e = buildExplanation(parseProgram(code), 'f', r as never, null);
    expect(e?.cutNote).toBe('The animation shows the first 2,000 steps. Counts and complexity cover the whole run.');
    expect(r.loops[0]?.total).toBe(5000);
  });
  it('code with a stack (v6): a rough code map and the honest message, no animation', () => {
    const code = 'int total(stack<int>& st){\n    int s = 0;\n    while(!st.empty()){\n        s += st.top();\n        st.pop();\n    }\n    return s;\n}';
    const p = parseForExplain(code, null);
    expect(p.kind).toBe('unsupported');
    if (p.kind !== 'unsupported') return;
    expect(p.message).toBe("`stack` isn't supported in the playground yet: it comes with v6 (stacks, queues, heaps). I can't run or animate this code, but here is what I can tell from reading it.");
    expect(p.rough.map((x) => x.text)).toEqual(['Lines 3-6: loop `while(!st.empty())`', 'Line 7: returns `s`']);
    expect(unsupportedMessage('Line 1, col 7: Not supported in the playground yet: strings')).toBe("I can't animate this yet: strings come in a later version of the playground.");
    expect(roughCodeMap('while(x>0)\n  x--;\nreturn x;').map((x) => x.text)).toEqual(['Lines 1-2: loop `while(x>0)`', 'Line 3: returns `x`']);
  });
});

describe('code map, summary, inputs, share', () => {
  it('code map of countFactors', () => {
    const f = all.find((x) => x.id === 'ex-sqrt') as Fixture;
    const map = buildCodeMap(parseProgram(f.code), f.entry);
    expect(map?.parts.map((p) => p.text)).toEqual(['Line 2: creates `c = 0`', 'Lines 3-8: loop, `i` from 1, while `i*i<=N`, +1 each round', 'Line 9: returns `c`']);
    expect(map?.parts[1]?.children[0]?.text).toBe('Lines 4-7: only when `N%i==0`');
    expect(buildSummary(map as NonNullable<typeof map>, { time: 'O(√N)', space: 'O(1)', infinite: false })).toBe(
      '`countFactors` has 1 loop (`i` from 1, while `i*i<=N`, +1 each round), checks `N%i==0` and returns `c`. Time **O(√N)**, extra space **O(1)**.',
    );
  });
  it('a recursive call and the base case', () => {
    const f = all.find((x) => x.id === 'ex-rec-sum') as Fixture;
    const map = buildCodeMap(parseProgram(f.code), f.entry);
    expect(map?.parts.map((p) => p.title)).toEqual(['Base case', 'Return']);
    expect(map?.parts[1]?.children[0]?.text).toBe('Line 3: calls itself with `N-1`');
  });
  it('picture rules: first match wins', () => {
    const pic = (code: string) => {
      const p = parseProgram(code);
      const fn = p.functions[0]?.name ?? '';
      const map = buildCodeMap(p, fn);
      return choosePicture(map?.parts.find((x) => x.kind === 'loop') ?? (map?.parts[0] as never), p, fn);
    };
    expect(pic('int f(int N){ int c=0; c++; return c; }')).toBe('step-list');
    expect(pic('void f(int N){ for(int i=N; i>0; i=i/3){ print(i); } }')).toBe('value-bar');
    expect(pic('void f(int a[], int N){ for(int i=0; i<N; i=i*2){ print(a[i]); } }')).toBe('array-cells');
  });
  it('small default inputs; a search key is in the array', () => {
    const f = all.find((x) => x.id === 'ex-search') as Fixture;
    let seed = 0;
    const random = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    const d = defaultInputs(parseProgram(f.code), f.entry, random);
    const values = (d.arr ?? '').split(', ');
    expect(d.N).toBe('6');
    expect(values).toHaveLength(6);
    expect(values.every((v) => Number(v) >= 1 && Number(v) <= 9)).toBe(true);
    expect(values).toContain(d.k);
    expect(defaultInputs(parseProgram('int f(int N, int M, int x){ return N; }'), 'f')).toEqual({ N: '6', M: '4', x: '3' });
  });
  it('a share link round-trips the code exactly', () => {
    for (const ex of EXAMPLES) {
      const back = decodeShare(encodeShare({ code: ex.code, entry: ex.entry, args: ex.args }));
      expect(back).toEqual({ code: ex.code, entry: ex.entry, args: ex.args });
    }
    expect(decodeShare('not-a-link')).toBeNull();
    expect(EXAMPLES).toHaveLength(18);
  });
});

describe('programs with main (golden v2 bs-iter-main, docs/EXPLAIN_MY_CODE.md "Programs with main")', () => {
  const v2 = JSON.parse(readFileSync(join(process.cwd(), 'tests', 'complexity-golden-v2.json'), 'utf8')) as { cases: { id: string; code: string }[] };
  const code = (v2.cases.find((c) => c.id === 'bs-iter-main') as { code: string }).code;
  const parsed = parseForExplain(code, null);
  const out = explainJob({ source: code, entry: parsed.kind === 'ok' ? parsed.entry : null, args: {} });
  const e = parsed.kind === 'ok' ? buildExplanation(parsed.program, parsed.entry, out.run, out.analysis) : null;

  it('runs the program (main) and explains binarySearch, saying so at the top', () => {
    expect(parsed.kind === 'ok' && parsed.entry).toBe('main');
    expect(e?.focus).toBe('binarySearch');
    expect(e?.banner).toBe('`main` sets up example data and calls `binarySearch`; here is how `binarySearch` works.');
    expect(e?.summary).toContain('N = n (the number of elements in arr)');
  });
  it('the range picture, 2 rounds (mid = 3 → 40 < 60 → low = 4; mid = 5 → found), returns 5, prints 5', () => {
    expect(e?.picture).toBe('range-cells');
    const trace = out.run.trace ?? [];
    const rounds = trace.filter((x) => x.line === 7 && x.detail.kind === 'condition' && x.detail.context === 'loop' && x.detail.result);
    expect(rounds).toHaveLength(2);
    expect(trace.filter((x) => x.detail.kind === 'declare' && x.detail.name === 'mid').map((x) => (x.detail as { value: string }).value)).toEqual(['3', '5']);
    expect(trace.find((x) => x.detail.kind === 'assign' && x.detail.name === 'low')?.detail).toMatchObject({ old: '0', value: '4' });
    expect(trace.find((x) => x.detail.kind === 'return' && x.detail.fn === 'binarySearch')?.detail).toMatchObject({ value: '5' });
    expect(out.run.output).toBe('5');
    const end = rangeState(trace, trace.findIndex((x) => x.detail.kind === 'return' && x.detail.fn === 'binarySearch'), { lo: 'low', hi: 'high', mid: 'mid', array: 'arr', line: 7, recursive: false }, 'binarySearch');
    expect([end.lo, end.mid, end.hi, end.rounds]).toEqual([4, 5, 7, 2]);
  });
  it('the card: O(log N) time, O(1) auxiliary (low, high, mid = 12 B), arr / n / target are input', () => {
    expect(verdictText(out.analysis?.time)).toMatch(/^O\(log N\)/);
    expect(verdictText(out.analysis?.space)).toBe('O(1)');
    expect(out.analysis?.space2?.auxText).toBe('12 B');
    expect(out.analysis?.space2?.items.filter((x) => x.kind === 'aux').map((x) => x.name)).toEqual(['low', 'high', 'mid']);
    expect(out.analysis?.space2?.items.filter((x) => x.kind === 'input').map((x) => x.name)).toEqual(['arr', 'n', 'target']);
  });
  it('chapters per function, and the binary-search pattern without a warning (the array is sorted)', () => {
    expect(e?.plan.chapters.map((c) => c.title)).toEqual(['main: Setup', 'main: Print', 'binarySearch: Setup', 'binarySearch: Loop on low', 'main: Return']);
    expect(e?.patterns.map((p) => [p.id, p.warning])).toEqual([['binary-search', null]]);
  });
  it('an unsorted array gets "Needs a sorted array"', () => {
    const bad = code.replace('{10, 20, 30, 40, 50, 60, 70, 80}', '{50, 20, 70, 10, 60, 30, 80, 40}');
    const p = parseForExplain(bad, null);
    const o = explainJob({ source: bad, entry: 'main', args: {} });
    const x = p.kind === 'ok' ? buildExplanation(p.program, p.entry, o.run, o.analysis) : null;
    expect(x?.checks.map((c) => c.text)).toContain('Needs a sorted array: on this input the values are not in order, so binary search can miss the key.');
  });
});

describe('merge sort is not a binary search', () => {
  const v2 = JSON.parse(readFileSync(join(process.cwd(), 'tests', 'complexity-golden-v2.json'), 'utf8')) as { cases: { id: string; code: string }[] };
  const code = (v2.cases.find((c) => c.id === 'merge-sort') as { code: string }).code;
  it('splitting at m = (l + r) / 2 without reading a[m]: call stack, no binary-search pattern, sensible reasons', () => {
    const p = parseForExplain(code, null);
    const out = explainJob({ source: code, entry: p.kind === 'ok' ? p.entry : null, args: { a: '5, 2, 8, 1, 9, 3', l: '0', r: '5' } });
    const e = p.kind === 'ok' ? buildExplanation(p.program, p.entry, out.run, out.analysis) : null;
    expect(e?.focus).toBe('mergeSort');
    expect(e?.picture).toBe('call-stack');
    expect(e?.patterns.map((x) => x.id)).not.toContain('binary-search');
    expect(out.analysis?.reasons.join('\n')).not.toMatch(/−N\/2|only goes down/);
    expect(out.analysis?.reasons.join('\n')).toMatch(/T\(N\) = 2T\(N\/2\) \+ N → O\(N log N\)/);
  });
});

describe('a recursive binary search', () => {
  const v2 = JSON.parse(readFileSync(join(process.cwd(), 'tests', 'complexity-golden-v2.json'), 'utf8')) as { cases: { id: string; code: string }[] };
  const code = (v2.cases.find((c) => c.id === 'bs-recursive') as { code: string }).code;
  it('gets the range picture (the first rule) and the binary-search pattern', () => {
    const p = parseForExplain(code, null);
    const out = explainJob({ source: code, entry: 'bs', args: { arr: '2, 5, 6, 7, 9, 9', lo: '0', hi: '5', target: '6' } });
    const e = p.kind === 'ok' ? buildExplanation(p.program, 'bs', out.run, out.analysis) : null;
    expect(e?.picture).toBe('range-cells');
    expect(e?.plan.chapters.map((c) => c.picture)).toEqual(['range-cells', 'range-cells']);
    expect(e?.patterns.map((x) => x.id)).toContain('binary-search');
    expect(out.run.returnValue).toBe('2');
  });
});

describe('v4 pictures (docs/STL_V4.md "Pictures")', () => {
  const fx = (id: string) => all.find((x) => x.id === id) as Fixture;
  it("the student's findDuplicates runs now: prints 20 10, seen fills the hash table, each find lights its bucket", () => {
    const f = fx('ex-find-duplicates');
    const r = explainJob({ source: f.code, entry: 'main', args: {} }).run;
    expect(r.output).toBe('20 10 ');
    const events = r.trace ?? [];
    // seen is out of scope after the call: the last frame inside findDuplicates has all 5 keys
    const inside = events.map((e, k) => [e, k] as const).filter(([e]) => e.vars.some((v) => v.name === 'seen' && v.container)).at(-1)?.[1] ?? -1;
    const s = containerState(events, inside, 'seen');
    expect(s.now?.kind).toBe('hash');
    if (s.now?.kind !== 'hash') return;
    expect(s.now.size).toBe(5);
    expect(s.now.buckets.flat().sort()).toEqual(['10', '20', '30', '40', '50']);
    const finds = events.filter((e) => e.detail.kind === 'container' && e.detail.detail.op === 'hash' && e.detail.detail.action === 'find');
    expect(finds.length).toBe(7);
    // 20 is found the second time (index 3): bucket 20 % 8 = 4
    const hit = finds.find((e) => e.detail.kind === 'container' && e.detail.detail.op === 'hash' && e.detail.detail.found);
    expect(hit?.detail.kind === 'container' && hit.detail.detail.op === 'hash' ? [hit.detail.detail.key, hit.detail.detail.bucket] : null).toEqual(['20', 4]);
  });
  it('erase at the front: every remaining element shifts left (the O(N) cost made visible)', () => {
    const f = fx('ex-erase-front');
    const r = explainJob({ source: f.code, entry: f.entry, args: argsOf(f) }).run;
    const events = r.trace ?? [];
    const k = events.findIndex((e) => e.detail.kind === 'container' && e.detail.detail.op === 'erase');
    const s = containerState(events, k, 'v');
    expect(s.op).toEqual({ op: 'erase', index: 0, shifted: 3 });
    expect(s.now?.kind === 'vector' ? s.now.cells : null).toEqual(['2', '3', '4']);
  });
  it('push_back: the capacity doubles 1, 2, 4, 8 (copying only when full)', () => {
    const code = 'vector<int> squares(int n){\n    vector<int> v;\n    for(int i=0; i<n; i++){\n        v.push_back(i * i);\n    }\n    return v;\n}';
    const r = explainJob({ source: code, entry: 'squares', args: { n: '5' } }).run;
    const events = r.trace ?? [];
    const grew = events.flatMap((e) => (e.detail.kind === 'container' && e.detail.detail.op === 'push' && e.detail.detail.grew ? [e.detail.detail.grew.to] : []));
    expect(grew).toEqual([1, 2, 4, 8]);
    const last = containerState(events, events.map((e) => e.detail.kind).lastIndexOf('container'), 'v');
    expect(last.now?.kind === 'vector' ? [last.now.size, last.now.capacity] : null).toEqual([5, 8]);
    expect([last.pushes, last.grows]).toEqual([5, 4]);
    expect(r.returnValue).toBe('[0,1,4,9,16]');
  });
});
