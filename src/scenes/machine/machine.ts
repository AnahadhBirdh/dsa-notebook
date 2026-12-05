// `machine` (docs/LEARN_MODE.md): the CPU and its clock, the instructions of one iteration, an
// iteration counter, a timer bar with the 1 s line, and the verdict stamp. The verdict rule is the
// same as `tle-check`: under half the limit works, up to the limit might fail or pass, past it TLE.

import { evaluate, parseMath } from '../../lib/mathExpr';
import type { KindSpec, SceneState } from '../types';

export type MachineVerdict = 'works' | 'might fail or pass' | 'TLE';

/** The verdict for a run of `seconds` against the time limit. */
export function verdictFor(seconds: number, limitSec = 1): MachineVerdict {
  if (seconds < 0.5 * limitSec) return 'works';
  if (seconds <= limitSec) return 'might fail or pass';
  return 'TLE';
}

/** One run of a complexity at N: iterations, instructions and seconds (the same for runCode and tryIt). */
export function machineRun(expr: string, n: number, insPerIter: number, hz: number): { iterations: number; ticks: number; seconds: number } {
  const iterations = Math.round(evaluate(expr, n));
  const ticks = iterations * insPerIter;
  return { iterations, ticks, seconds: ticks / hz };
}

const num = (p: Record<string, unknown>, key: string, d: number) => (typeof p[key] === 'number' ? (p[key] as number) : d);

export const machine: KindSpec = {
  kind: 'machine',
  actions: ['buildIteration', 'runFor', 'setInsPerIter', 'runCode', 'verdict', 'tryIt'],
  anchors: ['cpu', 'iteration', 'counter', 'timer', 'verdict', 'controls'],
  checkParams: (p) => {
    const out: string[] = [];
    for (const k of ['hz', 'insPerIter', 'limitSec']) if (p[k] !== undefined && typeof p[k] !== 'number') out.push(`\`${k}\` is a number`);
    if (!Array.isArray(p.instructions) || !(p.instructions as unknown[]).every((x) => typeof x === 'string')) out.push('`instructions` is a list of chip labels');
    else if (!p.countOnly && (p.instructions as string[]).length !== num(p, 'insPerIter', 10)) out.push('`instructions` has `insPerIter` chips (or set `countOnly`)');
    return out;
  },
  initial: (p) => {
    const hz = num(p, 'hz', 1e9);
    const k = num(p, 'insPerIter', 10);
    return { ticks: 0, iters: 0, seconds: 0, chipsLit: 0, insPerIter: k, verdict: null, iterations: null, n: null, label: null, perSecond: hz / k };
  },
  apply: (s0, beat, p) => {
    const s: SceneState = { ...s0 };
    const hz = num(p, 'hz', 1e9);
    const args = beat.args ?? {};
    const k = s.insPerIter as number;
    switch (beat.do) {
      case 'buildIteration':
        s.chipsLit = k;
        s.ticks = (s.ticks as number) + k;
        s.iters = (s.iters as number) + 1;
        break;
      case 'runFor': {
        const sec = Number(args.seconds ?? 1);
        s.ticks = sec * hz;
        s.iters = (sec * hz) / k;
        s.seconds = sec;
        break;
      }
      case 'setInsPerIter': {
        const nk = Number(args.k);
        s.insPerIter = nk;
        s.chipsLit = nk;
        s.perSecond = hz / nk;
        break;
      }
      case 'runCode': {
        const n = Number(args.n);
        const r = machineRun(String(args.expr), n, k, hz);
        s.iterations = r.iterations;
        s.iters = r.iterations;
        s.ticks = r.ticks;
        s.seconds = r.seconds;
        s.n = n;
        s.label = String(args.label ?? args.expr);
        s.verdict = null;
        break;
      }
      case 'verdict':
        s.verdict = verdictFor(s.seconds as number, num(p, 'limitSec', 1));
        break;
      default:
        break; // tryIt: shows the pickers; each run is computed with machineRun
    }
    return s;
  },
};

/** Checks the expressions a tryIt beat offers. */
export function checkTryIt(args: Record<string, unknown>): string[] {
  const out: string[] = [];
  if (!Array.isArray(args.ns)) out.push('tryIt needs `ns`');
  const exprs = args.exprs as { label: string; expr: string }[] | undefined;
  if (!Array.isArray(exprs)) out.push('tryIt needs `exprs`');
  else for (const e of exprs) {
    try {
      parseMath(e.expr);
    } catch (err) {
      out.push(`tryIt expr: ${(err as Error).message}`);
    }
  }
  return out;
}
