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
import { defaultEntry } from '../playground/interpreter';
import { parseProgram } from '../playground/parser';
import { cxEqual, cxLeq, formatCx, minParts, mono, vars, type Cx } from './cx';
import { fit, measure, type Fit, type Measurement } from './measure';
import { analyzeStatic, type StaticResult } from './static';

export type Status = 'confirmed' | 'analysed' | 'upper-bound' | 'measured' | 'unknown' | 'mismatch' | 'infinite';

export interface Part {
  /** The answer, or null for "Can't determine exactly". */
  cx: Cx | null;
  /** "O(N)", "≈ O(N)" or "Can't determine exactly". */
  text: string;
  status: Status;
  /** The confidence wording shown next to it. */
  detail: string;
}

export interface Analysis {
  entry: string | null;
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

const unknown = (detail: string, status: Status = 'unknown'): Part => ({ cx: null, text: UNKNOWN_TEXT, status, detail });

export function verdict(staticCx: Cx | null, upper: boolean, measured: Fit | null, what: 'time' | 'space', onBug: (text: string) => void, dataInputs = false): Part {
  const g = measured?.cx ?? null;
  if (staticCx && !upper) {
    const f = formatCx(staticCx);
    if (!g) return { cx: staticCx, text: f, status: 'analysed', detail: "analysed (couldn't confirm by running)" };
    if (cxEqual(g, staticCx)) return { cx: staticCx, text: `${f} ✓`, status: 'confirmed', detail: 'analysed and confirmed by running' };
    onBug(`${what}: static ${f} but measured ${formatCx(g)}`);
    return unknown(`the analysis says ${f} but running it looks like ${formatCx(g)}: please report this`, 'mismatch');
  }
  if (staticCx && upper) {
    const f = formatCx(staticCx);
    if (g && cxLeq(g, staticCx) && dataInputs) {
      // the work depends on the DATA: the generated inputs may miss the worst case, so the bound wins
      const same = cxEqual(g, staticCx);
      return {
        cx: staticCx,
        text: `${f} worst case${same ? ' ✓' : ''}`,
        status: same ? 'confirmed' : 'upper-bound',
        detail: same ? 'the worst case from the code, confirmed by running the worst inputs' : `worst case from the code; on these inputs it behaved like ${formatCx(g)}`,
      };
    }
    if (g && cxLeq(g, staticCx)) {
      return { cx: g, text: `≈ ${formatCx(g)}`, status: 'measured', detail: `measured at every size; the code alone only shows at most ${f}, because a loop can stop early` };
    }
    if (g) {
      onBug(`${what}: upper bound ${f} but measured ${formatCx(g)}`);
      return unknown(`the code says at most ${f} but running it looks like ${formatCx(g)}: please report this`, 'mismatch');
    }
    return unknown(`at most ${f} (a loop can stop early), and the measurement was inconclusive`);
  }
  if (g) return { cx: g, text: `≈ ${formatCx(g)}`, status: 'measured', detail: 'measured, not proven' };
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

export function analyzeSource(source: string, entry?: string, args: Record<string, string> = {}, inputs: Record<string, string[]> = {}): Analysis {
  let program;
  try {
    program = parseProgram(source);
  } catch (e) {
    if (e instanceof PlaygroundError) {
      return { entry: null, time: unknown(e.message), space: unknown(e.message), reasons: [], why: null, spaceFormula: null, staticResult: null, measurement: null, error: e };
    }
    throw e;
  }
  const name = entry ?? defaultEntry(program);
  if (!name) {
    const none = unknown('there is no function to analyse');
    return { entry: null, time: none, space: none, reasons: [], why: null, spaceFormula: null, staticResult: null, measurement: null, error: null };
  }
  const st = analyzeStatic(program, name);
  const m = measure(program, name, args, inputs);
  // inputs that are data (arrays, a search key): a run at a size is not automatically its worst case
  const dataInputs = (program.functions.find((f) => f.name === name)?.params ?? []).some((p) => p.dims || p.name in inputs);
  const bugs: string[] = [];
  const onBug = (text: string) => {
    bugs.push(text);
    console.warn(`[complexity analyzer] disagreement in ${name}: ${text}`);
  };
  const error = m.kind === 'error' ? m.error : null;
  // An infinite loop: no time complexity ("never ends"), but its extra space is still known.
  if (error && error.kind === 'runaway') {
    const time: Part = { cx: null, text: 'Never ends (infinite loop)', status: 'infinite', detail: error.message };
    const space = verdict(st.space, false, null, 'space', onBug);
    return { entry: name, time, space, reasons: st.reasons, why: st.why, spaceFormula: st.spaceFormula, staticResult: st, measurement: m, error };
  }
  // The code doesn't finish otherwise (a runaway recursion, an error): no complexity to give.
  if (error && (error.kind === 'recursion' || error.kind === 'runtime' || error.kind === 'name' || error.kind === 'type' || error.kind === 'unsupported')) {
    const why = unknown(error.message);
    return { entry: name, time: why, space: why, reasons: st.reasons, why: st.why, spaceFormula: st.spaceFormula, staticResult: st, measurement: m, error };
  }
  const time = verdict(st.time, st.upper, m.kind === 'ok' ? minAware(st.time, m) : null, 'time', onBug, dataInputs);
  const space = verdict(st.space, false, m.kind === 'ok' ? m.space : null, 'space', onBug);
  if (time.status === 'measured' && st.why) time.detail = `${time.detail} (${st.why})`;
  return { entry: name, time, space, reasons: st.reasons, why: st.why, spaceFormula: st.spaceFormula, staticResult: st, measurement: m, error };
}
