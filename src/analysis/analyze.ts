// The complexity analyzer (docs/COMPLEXITY.md): static analysis (the "why") + measurement (the
// "check"), combined by "The verdict" table. The accuracy rule: never a confident wrong answer.
//
// | Static            | Measured            | Shown                                                      |
// | O(f) exact        | ≈ O(f)              | O(f) ✓ "analysed and confirmed by running"                 |
// | O(f) exact        | inconclusive        | O(f) "analysed (couldn't confirm by running)"              |
// | upper bound O(f)  | ≈ O(g), g ≤ f       | ≈ O(g), with "at most O(f) from the code" (see below)      |
// | not analysable    | ≈ O(g)              | ≈ O(g) "measured, not proven" + why                        |
// | not analysable    | inconclusive        | Can't determine exactly + the measurements                 |
// | O(f) exact        | ≈ O(g), g ≠ f       | Can't determine exactly: both shown, logged as an analyzer bug |
//
// Upper bound + smaller measurement: for code whose work depends on DATA (arrays, a search key: v2)
// the spec's table shows "O(f) worst case" ("on these inputs it behaved like O(g)"). For whole-number
// inputs only (v1), a run at each size IS that size's worst case: the measured growth is what the
// code does, and claiming O(f) would be wrong (a loop that always breaks at i = 5 is O(1), not O(N)).

import { PlaygroundError } from '../playground/errors';
import { resolveEntry, run } from '../playground/interpreter';
import { parseSource, type LangId } from '../lang';
import { cxEqual, cxLeq, formatCx, minParts, mono, ONE, vars, type Cx } from './cx';
import { fit, measure, type Fit, type Measurement } from './measure';
import { chooseFocus, FIXED_REASON, fixedArrayRisks, registerProgram, sizeRoles } from './roles';
import type { FunctionDecl, Program, Stmt } from '../playground/ast';
import { detectUnsupported, estimateFromReading, unsupportedText, type Estimate } from './estimate';
import { analyzeStatic, type StaticResult } from './static';
import { detectPatterns } from '../lib/explain/patterns';

/** v4 traps the analysis is sure about (docs/STL_V4.md "Pictures": warnings), shown in "Things to check". */
const STL_WARNINGS = new Set(['erase-front-in-loop', 'insert-front-in-loop', 'pass-by-value-copy', 'size-minus-one-unsigned']);

export type Status = 'confirmed' | 'analysed' | 'upper-bound' | 'measured' | 'unknown' | 'mismatch' | 'infinite';

export interface Part {
  /** The answer, or null for "Can't determine exactly". */
  cx: Cx | null;
  /** "O(N)", "≈ O(N)" or "Can't determine exactly". */
  text: string;
  status: Status;
  /** The confidence wording shown next to it. */
  detail: string;
  /**
   * How tight the answer is (null: no answer).
   *   exact        the code's growth, whatever the input (no early exit decides it)
   *   worst-case   an early exit can make it faster, but a worst-case input really reaches this growth
   *                (a missing key, an all-distinct array, sorted input): confirmed by running it
   *   upper-bound  the code can't need more, but no input was seen reaching it: early exits can
   *                make it faster on most inputs (countPrimes with isPrime's early return)
   */
  bound: Bound;
  /** worst case: which inputs reach it ("already sorted input"), and the average when known ("O(N log N)"). */
  worstInput?: string | null;
  average?: string | null;
  /** average (hash containers): the worst case if many keys collide ("O(N²)"). */
  hashWorst?: string | null;
}

/**
 * The verdict kind (docs/ROBUSTNESS.md "Verdict kinds"; docs/STL_V4.md: `average` for code whose
 * bound rests on hashing: O(1) per unordered_map / unordered_set operation on average, O(N) worst).
 */
export type Bound = 'exact' | 'worst-case' | 'upper-bound' | 'average' | 'cannot-determine';

export const HASH_WORST_NOTE = 'worst case if many hash collisions';

export const UPPER_BOUND_NOTE = 'early exits make it faster on most inputs';

/** The label shown with an answer: "O(N²) worst case (already sorted input); average O(N log N)". */
export function verdictLabel(p: Part): string {
  const base = p.text.replace(/\s*✓$/, '');
  if (p.bound === 'upper-bound') return `${base}: ${UPPER_BOUND_NOTE}`;
  if (p.bound === 'worst-case') return `${base}${p.worstInput ? ` (${p.worstInput})` : ''}${p.average ? `; average ${p.average}` : ''}`;
  if (p.bound === 'average') return `${base}${p.hashWorst ? `; ${p.hashWorst} ${HASH_WORST_NOTE}` : ''}`;
  return base;
}

export interface Analysis {
  /** The function the verdict is about (docs/COMPLEXITY.md "Which code is analysed"); null: only main, fixed data. */
  entry: string | null;
  focus: string | null;
  /** Its size inputs ("n") and what they mean ("N = n (the number of elements in arr)"). */
  sizes: string[];
  sizeText: string[];
  /** "`main` only sets up fixed example data and calls `binarySearch`. …" */
  mainNote: string | null;
  /** Other algorithm functions main calls (one card each). */
  others: string[];
  /** "Things to check" the analysis is sure about (a fixed-size array a growing index overflows). */
  warnings: string[];
  /** The answer only holds up to this N (a fixed-size array's capacity), or null; and why ("temp"). */
  validUpTo: number | null;
  validUpToWhy: string | null;
  /** Code the playground can't run yet: what is missing, and an estimate from reading it. */
  unsupported: string | null;
  estimate: Estimate | null;
  time: Part;
  space: Part;
  /** Static analysis' reasoning lines ("Line 2: i doubles each round → about log₂N rounds"). */
  reasons: string[];
  /** Why static analysis couldn't decide (if it couldn't). */
  why: string | null;
  /** "x 4 B + y 4 B + z 8 B = 16 B → O(1)" */
  spaceFormula: string | null;
  staticResult: StaticResult | null;
  measurement: Measurement | null;
  /** The code doesn't run (syntax error, infinite loop…). */
  error: PlaygroundError | null;
}

export const UNKNOWN_TEXT = "Can't determine exactly";

const unknown = (detail: string, status: Status = 'unknown'): Part => ({ cx: null, text: UNKNOWN_TEXT, status, detail, bound: 'cannot-determine' });

/** How the code alone limits the answer: its exact growth, a worst case that some input reaches, or only an upper bound. */
export type StaticKind = 'exact' | 'worst-case' | 'upper';

/** The safety net (docs/ROBUSTNESS.md): reading the code and running it point to different classes. */
function disagree(f: string, g: string): Part {
  return { cx: null, text: DISAGREE_TEXT, status: 'mismatch', detail: `reading the code says ${f}, running it looks like ${g}. This is a bug in the analyzer: please report it.`, bound: 'cannot-determine' };
}

export const DISAGREE_TEXT = "Can't determine: my two checks disagree";

export function verdict(
  staticCx: Cx | null,
  upper: boolean | StaticKind,
  measured: Fit | null,
  what: 'time' | 'space',
  onBug: (text: string) => void,
  dataInputs = false,
  grows = true,
  cappedAt: number | null = null,
  extra: { worstInput?: string | null; average?: string | null } = {},
): Part {
  const kind: StaticKind = upper === true ? 'upper' : upper === false ? 'exact' : upper;
  // nothing can grow: there is nothing to measure, so a measured "≈ O(1)" would be a guess
  if (!grows && !staticCx) return unknown("the input doesn't grow (no size parameter), and the code alone couldn't be analysed");
  const g = measured?.cx ?? null;
  const notes = { worstInput: extra.worstInput ?? null, average: extra.average ?? null };
  if (staticCx && kind === 'exact') {
    const f = formatCx(staticCx);
    if (!g) return { cx: staticCx, text: f, status: 'analysed', detail: "analysed (couldn't confirm by running)", bound: 'exact' };
    if (cxEqual(g, staticCx)) return { cx: staticCx, text: `${f} ✓`, status: 'confirmed', detail: 'analysed and confirmed by running', bound: 'exact' };
    // sizes capped by a fixed-size array (N ≤ 100): constants hide the growth, so running can't overrule the code
    if (cappedAt !== null) return { cx: staticCx, text: f, status: 'analysed', detail: `analysed from the code (running it only up to N = ${cappedAt}, where constant sizes hide the growth, can't confirm it)`, bound: 'exact' };
    onBug(`${what}: static ${f} but measured ${formatCx(g)}`);
    return disagree(f, formatCx(g));
  }
  if (staticCx && kind === 'worst-case') {
    // a worst-case input of every size exists (from the code's shape): running easier inputs may be faster
    const f = formatCx(staticCx);
    if (g && cxEqual(g, staticCx)) return { cx: staticCx, text: `${f} worst case ✓`, status: 'confirmed', detail: `the worst case from the code, confirmed by running ${notes.worstInput ?? 'the worst inputs'}`, bound: 'worst-case', ...notes };
    if (g && !cxLeq(g, staticCx)) {
      onBug(`${what}: worst case ${f} but measured ${formatCx(g)}`);
      return disagree(`at most ${f}`, formatCx(g));
    }
    return { cx: staticCx, text: `${f} worst case`, status: 'analysed', detail: `the worst case from the code${notes.worstInput ? ` (${notes.worstInput})` : ''}${g ? `; on the measured inputs it behaved like ${formatCx(g)}` : ''}`, bound: 'worst-case', ...notes };
  }
  if (staticCx && kind === 'upper') {
    const f = formatCx(staticCx);
    // a worst-case input really reaches the code's growth (the largest work over the generated inputs)
    if (g && cxEqual(g, staticCx)) {
      return { cx: staticCx, text: `${f} worst case ✓`, status: 'confirmed', detail: 'the worst case from the code, confirmed by running the worst inputs', bound: 'worst-case', ...notes };
    }
    if (g && cxLeq(g, staticCx) && dataInputs) {
      // the work depends on the DATA, and no generated input reached the code's growth: only an upper bound
      return { cx: staticCx, text: `${f}, upper bound`, status: 'upper-bound', detail: `${UPPER_BOUND_NOTE} (on these inputs it behaved like ${formatCx(g)})`, bound: 'upper-bound' };
    }
    if (g && cxLeq(g, staticCx)) {
      return { cx: g, text: `≈ ${formatCx(g)}`, status: 'measured', detail: `measured at every size; the code alone only shows at most ${f}, because a loop can stop early`, bound: 'exact' };
    }
    if (g) {
      onBug(`${what}: upper bound ${f} but measured ${formatCx(g)}`);
      return disagree(`at most ${f}`, formatCx(g));
    }
    // the worst case from the code (the exit never happens) is what Big O reports
    return { cx: staticCx, text: `${f}, upper bound`, status: 'upper-bound', detail: `${UPPER_BOUND_NOTE} (running it couldn't confirm the exact curve)`, bound: 'upper-bound' };
  }
  if (g) return { cx: g, text: `≈ ${formatCx(g)}`, status: 'measured', detail: 'measured, not proven', bound: 'exact' };
  return unknown('the code is outside the patterns the analysis knows, and the measurement was inconclusive');
}

/**
 * A static answer with min(a, b) can't be seen by growing a or b alone (the other one caps it).
 * Check it on the run where all sizes grow together: there min(t, t) = t.
 */
function minAware(staticCx: Cx | null, m: Measurement & { kind: 'ok' }): Fit {
  const hasMin = staticCx?.some((x) => vars(x).some((v) => minParts(v)));
  if (!staticCx || !hasMin || !m.joint) return m.time;
  const together: Cx = staticCx.map((x) => {
    const out = mono();
    for (const p of Object.values(x.pow)) out.pow.__t = (out.pow.__t ?? 0) + p;
    for (const [v, q] of Object.entries(x.log)) if (!minParts(v)) out.log.__t = (out.log.__t ?? 0) + q;
    return out;
  });
  const f = fit(m.joint, 'work', '__t');
  return f.cx && cxEqual(f.cx, together) ? { cx: staticCx, ranking: f.ranking, constant: f.constant } : { cx: null, ranking: f.ranking, constant: NaN };
}

export function analyzeSource(source: string, entry?: string, args: Record<string, string> = {}, inputs: Record<string, string[]> = {}, lang: LangId = 'cpp'): Analysis {
  const none = { focus: null, sizes: [] as string[], sizeText: [] as string[], mainNote: null, others: [] as string[], warnings: [] as string[], validUpTo: null, validUpToWhy: null, unsupported: null as string | null, estimate: null as Estimate | null };
  let program;
  try {
    program = parseSource(source, lang);
  } catch (e) {
    if (e instanceof PlaygroundError) {
      // a feature the playground can't run yet: say which, and estimate from reading the code
      const feature = detectUnsupported(source);
      if (feature) {
        const text = unsupportedText(feature);
        const estimate = estimateFromReading(source);
        return { entry: null, ...none, unsupported: text, estimate, time: unknown(text), space: unknown(text), reasons: estimate?.reasons ?? [], why: null, spaceFormula: null, staticResult: null, measurement: null, error: e };
      }
      return { entry: null, ...none, time: unknown(e.message), space: unknown(e.message), reasons: [], why: null, spaceFormula: null, staticResult: null, measurement: null, error: e };
    }
    throw e;
  }
  // `twoSum` also names a LeetCode method `Solution::twoSum` (docs/STL_V4.md "LeetCode format")
  if (entry) entry = resolveEntry(program, entry) ?? entry;
  let choice = chooseFocus(program, entry);
  // a whole program that reads its size (scanf("%d", &N) / cin >> N in main): N is the input
  if (choice.fixed && (!entry || entry === 'main')) {
    const withInput = inputAsParameters(program);
    if (withInput) {
      program = withInput.program;
      registerProgram(program);
      const names = withInput.inputs.map((n) => `\`${n}\``).join(' and ');
      choice = { focus: 'main', others: [], mainNote: `\`main\` reads ${names} from the Input box: ${withInput.inputs.length > 1 ? 'they are' : 'it is'} the input, so the analysis treats ${withInput.inputs.length > 1 ? 'them' : 'it'} like parameters of main.`, fixed: false };
    }
  }
  if (choice.fixed) {
    // only main, with fixed data: nothing grows. Run it once (an infinite loop is still named).
    const name = program.functions.find((f) => f.name === 'main')?.name ?? program.functions[0]?.name ?? null;
    if (!name) {
      const no = unknown('there is no function to analyse');
      return { entry: null, ...none, time: no, space: no, reasons: [], why: null, spaceFormula: null, staticResult: null, measurement: null, error: null };
    }
    const r = run(program, { entry: name, maxWork: 50_000_000 });
    const st = analyzeStatic(program, name);
    if (r.error && r.error.kind === 'runaway') {
      return { entry: name, ...none, mainNote: choice.mainNote, time: { cx: null, text: 'Never ends (infinite loop)', status: 'infinite', detail: r.error.message, bound: 'cannot-determine' }, space: unknown(r.error.message), reasons: st.reasons, why: null, spaceFormula: st.spaceFormula, staticResult: st, measurement: null, error: r.error };
    }
    if (r.error) {
      const why = unknown(r.error.message);
      return { entry: name, ...none, mainNote: choice.mainNote, time: why, space: why, reasons: st.reasons, why: null, spaceFormula: st.spaceFormula, staticResult: st, measurement: null, error: r.error };
    }
    const fixed: Part = { cx: ONE, text: 'O(1)', status: 'analysed', detail: FIXED_REASON, bound: 'exact' };
    return { entry: name, ...none, mainNote: choice.mainNote, time: fixed, space: { ...fixed }, reasons: [FIXED_REASON, ...st.reasons], why: null, spaceFormula: st.spaceFormula, staticResult: st, measurement: null, error: null };
  }
  const name = choice.focus as string;
  const fn = program.functions.find((f) => f.name === name);
  const roles = fn ? sizeRoles(fn) : null;
  const risks = fixedArrayRisks(program, name);
  const validUpTo = risks.length ? Math.min(...risks.map((r) => r.size)) : null;
  const validUpToWhy = risks.length ? (risks.find((r) => r.size === validUpTo)?.name ?? null) : null;
  const stlWarnings = detectPatterns(program, name, null).flatMap((p) => (p.warning && STL_WARNINGS.has(p.id) ? [p.warning] : []));
  const focusInfo = { focus: name, sizes: roles?.sizes ?? [], sizeText: roles?.describe ?? [], mainNote: choice.mainNote, others: choice.others, warnings: [...risks.map((r) => r.warning), ...stlWarnings], validUpTo, validUpToWhy, unsupported: null, estimate: null };
  // the student's inputs belong to the function they ran: only use them when that is the focus
  const ownArgs = entry === name ? args : {};
  const st = analyzeStatic(program, name);
  const m = measure(program, name, ownArgs, inputs);
  // inputs that are data (arrays, a search key): a run at a size is not automatically its worst case
  const dataInputs = (fn?.params ?? []).some((p) => p.dims || p.name in inputs);
  const grows = (roles?.sizes.length ?? 0) > 0;
  const bugs: string[] = [];
  const onBug = (text: string) => {
    bugs.push(text);
    console.warn(`[complexity analyzer] disagreement in ${name}: ${text}`);
  };
  const error = m.kind === 'error' ? m.error : null;
  const base = { entry: name, ...focusInfo, reasons: st.reasons, why: st.why, spaceFormula: st.spaceFormula, staticResult: st, measurement: m };
  // An infinite loop: no time complexity ("never ends"), but its extra space is still known.
  if (error && error.kind === 'runaway') {
    const time: Part = { cx: null, text: 'Never ends (infinite loop)', status: 'infinite', detail: error.message, bound: 'cannot-determine' };
    const space = verdict(st.space, false, null, 'space', onBug);
    return { ...base, time, space, error };
  }
  // The code doesn't finish otherwise (a runaway recursion, an error): no complexity to give.
  if (error && (error.kind === 'recursion' || error.kind === 'runtime' || error.kind === 'name' || error.kind === 'type' || error.kind === 'unsupported')) {
    const why = unknown(error.message);
    return { ...base, time: why, space: why, error };
  }
  let time = verdict(st.time, st.kind ?? (st.upper ? 'upper' : 'exact'), m.kind === 'ok' ? minAware(st.time, m) : null, 'time', onBug, dataInputs, grows, validUpTo, { worstInput: st.worstInput ?? null, average: st.average ?? null });
  // hashing decides the bound: the average answer, with the worst case of colliding keys (docs/STL_V4.md)
  if (st.hashWorst && time.cx && time.status !== 'mismatch') {
    const f = formatCx(time.cx);
    time = { cx: time.cx, text: `${f} average${time.text.endsWith('✓') ? ' ✓' : ''}`, status: time.status, detail: `${time.status === 'confirmed' ? 'analysed and confirmed by running' : time.detail}; unordered_map / unordered_set operations are O(1) on average`, bound: 'average', hashWorst: formatCx(st.hashWorst) };
  }
  // a growing stack in a worst-case shape (Euclid's recursion, quick sort on sorted input) is a worst case too
  const spaceKind = st.kind === 'worst-case' && st.space && st.space.some((x) => vars(x).length > 0) ? 'worst-case' : 'exact';
  const space = verdict(st.space, spaceKind, m.kind === 'ok' ? m.space : null, 'space', onBug, false, grows, validUpTo, { worstInput: st.worstInput ?? null });
  if (time.status === 'measured' && st.why) time.detail = `${time.detail} (${st.why})`;
  return { ...base, time, space, error };
}

/**
 * `main` reads plain variables from the Input box at its top level (`int N; scanf("%d", &N);`):
 * the same program with those variables as main's parameters, so their size can be analysed and
 * measured like a function's (Class 6.5: factorial and nCr inside main). The syntax tree nodes are
 * the same, so line numbers stay. Null when main reads nothing (or reads in a loop: that is data).
 */
export function inputAsParameters(program: Program): { program: Program; inputs: string[] } | null {
  const main = program.functions.find((f) => f.name === 'main');
  if (!main) return null;
  const top = main.body.body;
  const declared = new Map<string, Stmt & { kind: 'decl' }>();
  for (const s of top) if (s.kind === 'decl' && !s.stl && !s.auto) for (const d of s.decls) if (!d.dims) declared.set(d.name, s);
  const reads: Stmt[] = [];
  const inputs: string[] = [];
  for (const s of top) {
    if (s.kind !== 'expr' || s.expr.kind !== 'call' || (s.expr.name !== '__cin' && s.expr.name !== 'scanf')) continue;
    const targets = s.expr.name === 'scanf' ? s.expr.args.slice(1).map((a) => (a.kind === 'unary' && a.op === '&' ? a.arg : a)) : s.expr.args;
    if (!targets.every((t) => t.kind === 'var' && declared.has(t.name))) return null;
    for (const t of targets) if (t.kind === 'var' && !inputs.includes(t.name)) inputs.push(t.name);
    reads.push(s);
  }
  if (inputs.length === 0) return null;
  const params = inputs.map((n) => ({ type: (declared.get(n) as Stmt & { kind: 'decl' }).type, name: n }));
  const body = top
    .filter((s) => !reads.includes(s))
    .flatMap((s): Stmt[] => {
      if (s.kind !== 'decl' || !s.decls.some((d) => inputs.includes(d.name))) return [s];
      const decls = s.decls.filter((d) => !inputs.includes(d.name));
      return decls.length ? [{ ...s, decls }] : [];
    });
  const newMain: FunctionDecl = { ...main, params, body: { ...main.body, body } };
  return { program: { ...program, functions: program.functions.map((f) => (f === main ? newMain : f)) }, inputs };
}
