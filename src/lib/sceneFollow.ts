// The See it scene of a CODE step follows "Change the numbers" (src/lib/tryIt.ts): when the student
// changes N or a loop limit, the scene is rebuilt from the changed copy of the step, so See it, the
// counters and the Variables card show the same numbers as the Notes view. The learn file is never
// edited. Quick-check questions are left out (their answers belong to the notes' numbers). Where a
// scene cannot show the change (a loop too long for the track, a code edit the scene does not model)
// followScene gives null and the lesson page shows the Notes view instead.
import { formatSceneNumber } from './formatSceneNumber';
import { evaluate } from './mathExpr';
import type { Beat, Scene } from '../scenes/types';
import type { Step } from '../types/lesson';

const fmt = (x: number) => formatSceneNumber(x);
/** The longest loop the track draws, and the most values the odometer adds one by one. */
const MAX_TRACK = 24;
const MAX_VALUES = 12;

/** The first `for` header of the code: start, condition, bound and the iterations it runs. */
export function firstLoop(code: string): { v: string; start: number; op: string; boundText: string; count: (n: number) => number } | null {
  const m = /for\s*\(\s*(?:int|long(?:\s+long)?)?\s*(\w+)\s*=\s*([^;]+);\s*\1\s*(<=|<|>=|>)\s*([^;]+?)\s*;\s*\1\s*(\+\+|--)\s*\)/.exec(code);
  if (!m) return null;
  const [, v, startText, op, boundText, upd] = m as unknown as [string, string, string, string, string, string];
  if (upd !== '++' || (op !== '<' && op !== '<=')) return null;
  try {
    const start = evaluate(startText.trim(), 0);
    evaluate(boundText.replace(/\bN\b/g, '1'), 1);
    return {
      v, start, op, boundText: boundText.trim(),
      count: (n) => Math.max(0, Math.floor(evaluate(boundText.trim(), n) - start + (op === '<=' ? 1 : 0))),
    };
  } catch {
    return null;
  }
}

export function followScene(notes: Step, changed: Step, scene: Scene): Scene | null {
  const d = changed.diagram;
  const codeChanged = (changed.code?.content ?? '') !== (notes.code?.content ?? '');
  switch (scene.kind) {
    case 'loop-machine': {
      if (d.type !== 'loop-run' || d.loops.length !== 1) return null;
      const l = d.loops[0]!;
      if (l.update !== '++' && l.update !== '--') return null;
      const bound = l.bound === 'N' ? d.n : Number(l.bound);
      const start = Number(l.start);
      if (!Number.isFinite(bound) || !Number.isFinite(start) || Math.abs(bound - start) > MAX_TRACK) return null;
      const header = `for(int ${l.var}=${start}; ${l.var}${l.cond}${l.bound}; ${l.var}${l.update})`;
      const beats: Beat[] = [
        { do: 'focus', who: 'Your loop', say: `The loop \`${header}\` as a machine, with **N = {n}**. The token on the track is **${l.var}**.` },
        { do: 'init', who: 'Start', say: `Start: \`int ${l.var}=${start}\` puts the token at **{value}**. This happens only **once**.` },
        { do: 'round', who: 'One round', say: 'The gate checks **{check}** → **{checkResult}**. Iterations so far: **{rounds}**.' },
        { do: 'runToEnd', who: 'To the end', say: '… until the gate checks **{check}** → **{checkResult}**: the loop stops.' },
        { do: 'focus', who: 'Count', say: 'The body ran **{rounds}** times: that is this loop\'s number of iterations.' },
      ];
      return {
        ...scene,
        params: { ...scene.params, var: l.var, start, cond: l.cond, bound: l.bound, update: l.update, n: d.n, track: [Math.min(start, bound, 0), Math.max(start, bound) + 1] },
        beats,
      };
    }
    case 'race': {
      // lane 0 is the code's own loop; lane 1 grows with N
      const loop = firstLoop(changed.code?.content ?? '');
      if (!loop || /\bN\b/.test(loop.boundText)) return null;
      const fixed = loop.count(0);
      const lanes = (scene.params.lanes as { label: string; expr: string }[]).map((lane, k) => (k === 0 ? { label: `This code: ${loop.v} ${loop.op} ${loop.boundText}`, expr: String(fixed) } : lane));
      const n = d.type === 'code-run' && typeof d.args?.N === 'number' ? d.args.N : null;
      const ns = n !== null ? [n, Math.min(n * 1000, 1e9)] : (scene.params.ns as number[]);
      const beats: Beat[] = ns.map((x, k) => ({
        do: 'setN', at: 'dial', who: `N = ${fmt(x)}`, args: { n: x },
        say: k === 0
          ? 'N = **{n}**: this code does **{count:0}** iterations, the loop to N does **{count:1}**.'
          : 'N = **{n}**: the loop to N grows to **{count:1}**; this code still does **{count:0}**: it does not grow with N → **O(1)**.',
      }));
      return { ...scene, params: { ...scene.params, lanes, ns }, beats };
    }
    case 'range-meter': {
      if (codeChanged || d.type !== 'code-run') return null;
      const n = d.args?.N;
      const ar = d.args?.ar;
      if (typeof n !== 'number' || !Array.isArray(ar) || n < 1 || n > MAX_VALUES) return null;
      const values = (ar as number[]).slice(0, n);
      const beats: Beat[] = [
        ...scene.beats.filter((b) => b.do === 'focus' && !b.checkpoint),
        ...values.map((x, k): Beat => ({
          do: 'addValue', at: 'odometer', who: `ar[${k}]`,
          say: k === values.length - 1 ? `Last one, + ${fmt(x)}: the true sum is **{trueSum}** and the int shows **{odometer}**.` : `s = s + ${fmt(x)} → the int shows **{odometer}**.`,
        })),
        { do: 'tryType', at: 'long', who: 'long long box', say: 'A long long holds **{trueSum}**: it **{fits}**.', args: { type: 'long' } },
      ];
      return { ...scene, params: { ...scene.params, n: [n, n], value: [Math.min(...values), Math.max(...values)], values }, beats };
    }
    case 'memory': {
      if (codeChanged || d.type !== 'space-tally') return null;
      // the whole scene stays at the student's N (the notes' "turn N up" beat says its line at their N)
      const beats = scene.beats.filter((b) => !b.checkpoint && b.do !== 'pause').map((b) => (b.do === 'setN' ? { ...b, args: { ...b.args, n: d.n } } : b));
      return { ...scene, params: { ...scene.params, n: d.n }, beats };
    }
    default:
      return null;
  }
}
