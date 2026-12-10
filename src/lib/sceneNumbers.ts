// "Change the numbers" for the See it scenes of steps WITHOUT code (Class 6: the CPU machine, the
// 1-second tray, the constraints meter). Each recipe changes the scene's params and beats (a copy;
// the learn file is never edited) and the scene's own state machine works out every number, so the
// picture, the narration and the box always agree. Quick-check questions are dropped from the
// student's version: their answers belong to the notes' numbers.
import { formatSceneNumber } from './formatSceneNumber';
import { runScene } from '../scenes/engine';
import type { Beat, Scene, SceneState } from '../scenes/types';
import type { OwnInput, OwnValues } from './ownNumbers';
import { trayCase, type TrayCase } from '../scenes/tray/machine';
import { INT_MAX, INT_MIN, LONG_MAX, LONG_MIN } from '../scenes/range-meter/machine';


export interface SceneRecipe {
  inputs: OwnInput[];
  build: (notes: Scene, v: OwnValues) => { scene: Scene } | { error: string };
  /** What the box says, from the student's scene run (its last state). */
  result: (last: SceneState, v: OwnValues, scene: Scene) => string;
  adjust?: (v: OwnValues, changed: string, before: OwnValues) => OwnValues;
}

const fmt = (x: number | bigint) => formatSceneNumber(x);
const noQuiz = (beats: Beat[]) => beats.filter((b) => !b.checkpoint);
const at = (v: OwnValues, id: string) => v[id] as number;

// ---------- the CPU machine ----------

const COMPLEXITIES = [
  { label: 'O(N)', expr: 'N' },
  { label: 'O(N log N)', expr: 'N*log2(N)' },
  { label: 'O(N√N)', expr: 'N*sqrt(N)' },
  { label: 'O(N²)', expr: 'N^2' },
];

/** One second (or more) of the clock: 10⁹ ticks each. */
const tlePower: SceneRecipe = {
  inputs: [{ id: 'seconds', name: 'seconds', value: 1, min: 1, max: 10 }],
  build(notes, v) {
    const s = at(v, 'seconds');
    const beats = noQuiz(notes.beats).map((b) => (b.do === 'runFor'
      ? { ...b, args: { ...b.args, seconds: s }, who: `${s} second${s === 1 ? '' : 's'}`, say: `Watch ${s} second${s === 1 ? '' : 's'} go by: **{ticks}** ticks = **{ticks}** instructions.` }
      : b));
    return { scene: { ...notes, beats } };
  },
  result: (last, v) => `${at(v, 'seconds')} s → ${fmt(last.ticks as number)} instructions`,
};

/** How many instructions one iteration takes: fewer iterations fit in the second. */
const tleAssume: SceneRecipe = {
  inputs: [{ id: 'k', name: 'instructions per iteration', value: 10, min: 1, max: 20 }],
  build(notes, v) {
    const k = at(v, 'k');
    return { scene: { ...notes, params: { ...notes.params, insPerIter: k, countOnly: true }, beats: noQuiz(notes.beats) } };
  },
  result: (last, v) => `${at(v, 'k')} per iteration → ${fmt(last.perSecond as number)} iterations in 1 s`,
};

/** Will my code pass? The student's own N, complexity and iteration weight, run on the machine. */
const tleRule: SceneRecipe = {
  inputs: [
    { id: 'n', name: 'N', value: 100000, min: 1, max: 1_000_000_000 },
    { id: 'c', name: 'complexity', value: 0, min: 0, max: COMPLEXITIES.length - 1, options: COMPLEXITIES.map((c) => c.label) },
    { id: 'k', name: 'instructions per iteration', value: 10, min: 1, max: 20 },
  ],
  build(notes, v) {
    const n = at(v, 'n');
    const k = at(v, 'k');
    const c = COMPLEXITIES[at(v, 'c')] ?? COMPLEXITIES[0]!;
    const beats: Beat[] = [
      ...(k !== 10 ? [{ do: 'setInsPerIter', at: 'iteration', who: 'Your iteration', say: `Each iteration does **{insPerIter}** instructions, so **{perSecond}** iterations fit in a second.`, args: { k } }] : []),
      { do: 'runCode', at: 'timer', who: `${c.label}, N = ${fmt(n)}`, say: `${c.label} with N = **${fmt(n)}**: **{iterations}** iterations → **{seconds} s**.`, args: { label: c.label, expr: c.expr, n } },
      { do: 'verdict', at: 'verdict', who: 'Verdict', say: 'The time limit is 1 s → **{verdict}**.' },
    ];
    return { scene: { ...notes, params: { ...notes.params, insPerIter: 10, countOnly: true }, beats } };
  },
  result: (last) => `${last.label}, N = ${fmt(last.n as number)}: ${fmt(last.seconds as number)} s → ${last.verdict}`,
};

// ---------- the 1-second tray ----------

const tleTry: SceneRecipe = {
  inputs: [{ id: 'n', name: 'N', value: 100000, min: 1, max: 1_000_000_000 }],
  build(notes, v) {
    const n = at(v, 'n');
    const beats = noQuiz(notes.beats).map((b) => (b.do === 'load'
      ? { ...b, say: `{label} with N = ${fmt(n)}: **{iterations}** iterations, {cubes} of the 100 places ({fill}). **{seconds} s** → **{verdict}**.` }
      : b));
    return { scene: { ...notes, params: { ...notes.params, n }, beats } };
  },
  result: (_last, v, scene) => {
    const cases = (scene.params.cases as TrayCase[]).map((c) => trayCase(c, at(v, 'n')));
    return cases.map((c) => `${c.label} ${c.verdict}`).join(' · ');
  },
};

// ---------- constraints: which type holds the sum ----------

function rangeRecipe(negative: boolean): SceneRecipe {
  return {
    inputs: [
      { id: 'n', name: 'max N', value: 100000, min: 1, max: 1_000_000 },
      { id: 'v', name: negative ? 'max |ar[i]|' : 'max ar[i]', value: 1_000_000_000, min: 1, max: 1_000_000_000_000_000 },
    ],
    build(notes, v) {
      const n = at(v, 'n');
      const val = at(v, 'v');
      const lo = negative ? -val : 1;
      const beats = noQuiz(notes.beats).map((b): Beat => {
        if (b.do === 'focus' && b.at === 'array') return { ...b, say: `Your constraints: 1 ≤ N ≤ ${fmt(n)} and ${fmt(lo)} ≤ ar[i] ≤ ${fmt(val)}. The judge **will** test the extremes.` };
        if (b.do === 'tryType') {
          const type = String((b.args ?? {}).type);
          return { ...b, say: type === 'int' ? 'Put the sums into an int (max {intMax}): **{fits}**.' : 'Into a long long (max {longMax}): **{fits}**.' };
        }
        return b;
      });
      // both boxes are tried, so the student sees int and long long for their numbers
      const types = new Set(beats.filter((b) => b.do === 'tryType').map((b) => String((b.args ?? {}).type)));
      if (!types.has('int')) beats.splice(beats.findIndex((b) => b.do === 'tryType'), 0, { do: 'tryType', at: 'int', who: 'int box', say: 'Put the sums into an int (max {intMax}): **{fits}**.', args: { type: 'int' } });
      return { scene: { ...notes, params: { ...notes.params, n: [1, n], value: [lo, val] }, beats } };
    },
    result: (last) => {
      const lo = last.min as bigint;
      const hi = last.max as bigint;
      const fits = (a: bigint, b: bigint) => lo >= a && hi <= b;
      return `sums ${fmt(lo)} … ${fmt(hi)} → ${fits(INT_MIN, INT_MAX) ? 'int is enough' : fits(LONG_MIN, LONG_MAX) ? 'needs long long' : 'too big even for long long'}`;
    },
  };
}

export const SCENE_RECIPES: Record<string, SceneRecipe> = {
  'class-06/tle-power': tlePower,
  'class-06/tle-assume': tleAssume,
  'class-06/tle-rule': tleRule,
  'class-06/tle-try': tleTry,
  'class-06/con-q': rangeRecipe(false),
  'class-06/con-q2': rangeRecipe(true),
};

/** The student's scene and the box's line; or an error to show. */
export function buildScene(r: SceneRecipe, notes: Scene, values: OwnValues): { scene: Scene; result: string } | { error: string } {
  const v: OwnValues = { ...Object.fromEntries(r.inputs.map((i) => [i.id, i.value])), ...values };
  for (const input of r.inputs) {
    const x = v[input.id] as number;
    if (!Number.isInteger(x) || x < input.min) return { error: `${input.name} must be a whole number from ${fmt(input.min)}.` };
    if (x > input.max) return { error: `${input.name} = ${fmt(x)} is too big here (try up to ${fmt(input.max)}).` };
  }
  const built = r.build(notes, v);
  if ('error' in built) return built;
  const run = runScene(built.scene);
  const last = run.states.at(-1) ?? {};
  return { scene: built.scene, result: r.result(last, v, built.scene) };
}
