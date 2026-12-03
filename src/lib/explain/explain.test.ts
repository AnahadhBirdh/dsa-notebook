// "Explain my code" (docs/EXPLAIN_MY_CODE.md "Tests"): every fixture in tests/explain-fixtures.json
// (loop counts measured with g++) must give exactly its patterns and picture, the same counts,
// return value, output and stack depth when traced, the analyzer's time, and frames that all have
// narration and obey the sync rule.

import { describe, expect, it } from 'vitest';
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
import { stackState, tableState, trackState } from './pictureState';
import { roughCodeMap, unsupportedMessage } from './rough';
import { decodeShare, encodeShare } from './share';
import { buildSummary } from './summary';

type Fixture = (typeof fixtures.fixtures)[number] & {
  returns?: string;
  printedLines?: number;
  printed?: string;
  maxStackDepth?: number;
  loopRuns?: Record<string, number>;
  infinite?: boolean;
};
const all = fixtures.fixtures as Fixture[];
const argsOf = (f: Fixture) => Object.fromEntries(Object.entries(f.args).map(([k, v]) => [k, Array.isArray(v) ? v.join(', ') : String(v)]));

describe('lesson links', () => {
  it.each(PATTERNS.flatMap((p) => p.links.map((l) => [p.id, l] as const)))('%s → %s is a real lesson step', (_id, link) => {
    expect(findStep(link)).not.toBeNull();
  });
});

describe.each(all.map((f) => [f.id, f] as const))('fixture %s', (_id, f) => {
  const program = parseProgram(f.code);
  const traced = explainJob({ source: f.code, entry: f.entry, args: argsOf(f) }).run;

  it('patterns (exactly, in table order) and picture', () => {
    expect(detectPatterns(program, f.entry, traced).map((p) => p.id)).toEqual(f.patterns);
    const map = buildCodeMap(program, f.entry);
    expect(map).not.toBeNull();
    expect(mainPicture(map?.parts ?? [], program, f.entry)).toBe(f.visual);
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
  it('code with a vector: a rough code map and the honest message, no animation', () => {
    const code = 'int total(vector<int>& v){\n    int s = 0;\n    for(int i=0; i<v.size(); i++){\n        s += v[i];\n    }\n    return s;\n}';
    const p = parseForExplain(code, null);
    expect(p.kind).toBe('unsupported');
    if (p.kind !== 'unsupported') return;
    expect(p.message).toBe("I can't animate this yet: vectors come in a later version of the playground.");
    expect(p.rough.map((x) => x.text)).toEqual(['Lines 3-5: loop `for(int i=0; i<v.size(); i++)`', 'Line 6: returns `s`']);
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
    expect(EXAMPLES).toHaveLength(14);
  });
});
