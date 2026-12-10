// "Change the numbers" on See it scenes (sceneNumbers.ts): every recipe points at a step without
// code that has a scene; with the notes' numbers the scene's numbers are unchanged; for small, notes',
// large and random inputs the student's scene passes the same scene check the learn files must
// pass, has no quiz left, and the box's line agrees with the scene's own state machine.
import { describe, expect, it } from 'vitest';
import learn06 from '../learn/class-06.json';
import lesson06 from '../lessons/class-06.json';
import { runScene } from '../scenes/engine';
import { machineRun, verdictFor } from '../scenes/machine/machine';
import { trayCase, type TrayCase } from '../scenes/tray/machine';
import type { Scene } from '../scenes/types';
import { checkScene } from './learnCheck';
import { changeOne, type OwnValues, type Recipe } from './ownNumbers';
import { buildScene, SCENE_RECIPES, type SceneRecipe } from './sceneNumbers';

const scenes: Record<string, Scene> = Object.fromEntries(Object.entries((learn06 as { steps: Record<string, { scene?: Scene }> }).steps).flatMap(([id, s]) => (s.scene ? [[`class-06/${id}`, s.scene]] : [])));
const steps06 = (lesson06 as { sections: { steps: { id: string; code?: unknown }[] }[] }).sections.flatMap((s) => s.steps);

function samples(r: SceneRecipe): OwnValues[] {
  const base = Object.fromEntries(r.inputs.map((i) => [i.id, i.value]));
  const out: OwnValues[] = [base];
  for (const i of r.inputs) for (const v of [i.min, i.max, i.min + 1, Math.floor((i.min + i.max) / 2), Math.min(i.max, 7)]) out.push(changeOne(r as unknown as Recipe, {}, i.id, v));
  let seed = 11;
  for (let k = 0; k < 20; k++) {
    out.push(Object.fromEntries(r.inputs.map((i) => {
      seed = (seed * 48271) % 2147483647;
      const top = k % 2 ? i.max : Math.min(i.max, i.min + 1000);
      return [i.id, i.min + (seed % (top - i.min + 1))];
    })));
  }
  return out;
}

describe('scene recipes', () => {
  for (const [key, r] of Object.entries(SCENE_RECIPES)) {
    it(`${key}: a step without code, with a scene`, () => {
      const id = key.split('/')[1];
      expect(steps06.find((s) => s.id === id)?.code, key).toBeUndefined();
      expect(scenes[key], key).toBeDefined();
    });
    it(`${key}: every sampled input gives a valid scene, without quiz questions`, () => {
      const notes = scenes[key] as Scene;
      let built = 0;
      for (const v of samples(r)) {
        const own = buildScene(r, notes, v);
        if ('error' in own) continue;
        built++;
        expect(checkScene(own.scene, key), `${key} ${JSON.stringify(v)}`).toEqual([]);
        expect(own.scene.beats.some((b) => b.checkpoint), key).toBe(false);
        const says = runScene(own.scene).says.join(' ');
        expect(says, `${key} ${JSON.stringify(v)}`).not.toMatch(/\{\w+\}|NaN|undefined|Infinity/);
        expect(own.result).not.toMatch(/NaN|undefined|Infinity/);
      }
      expect(built).toBeGreaterThan(10);
    });
  }

  it('with the notes\' numbers, the scenes compute the same numbers as the notes\' scenes', () => {
    for (const [key, r] of Object.entries(SCENE_RECIPES)) {
      const notes = scenes[key] as Scene;
      const own = buildScene(r, notes, {});
      if ('error' in own) throw new Error(own.error);
      if (key === 'class-06/tle-rule') continue; // replaced by the student's single run (checked below)
      const a = runScene(notes).states.at(-1);
      const b = runScene(own.scene).states.at(-1);
      expect(b, key).toEqual(a);
    }
  });

  it('tle-rule: the run and the verdict are the machine\'s, for every complexity, N and weight', () => {
    const r = SCENE_RECIPES['class-06/tle-rule'] as SceneRecipe;
    const exprs = ['N', 'N*log2(N)', 'N*sqrt(N)', 'N^2'];
    for (const n of [1, 10, 1000, 100000, 1000000, 100000000, 1000000000]) for (let c = 0; c < 4; c++) for (const k of [1, 10, 20]) {
      const own = buildScene(r, scenes['class-06/tle-rule'] as Scene, { n, c, k });
      if ('error' in own) throw new Error(own.error);
      const last = runScene(own.scene).states.at(-1) as Record<string, unknown>;
      const run = machineRun(exprs[c] as string, n, k, 1e9);
      expect(last.iterations).toBe(run.iterations);
      expect(last.seconds).toBeCloseTo(run.seconds, 12);
      expect(last.verdict).toBe(verdictFor(run.seconds));
    }
  });

  it('tle-try: every complexity\'s verdict at the student\'s N', () => {
    const r = SCENE_RECIPES['class-06/tle-try'] as SceneRecipe;
    const scene = scenes['class-06/tle-try'] as Scene;
    const own = buildScene(r, scene, { n: 1000000 });
    if ('error' in own) throw new Error(own.error);
    const want = (scene.params.cases as TrayCase[]).map((c) => `${c.label} ${trayCase(c, 1000000).verdict}`).join(' · ');
    expect(own.result).toBe(want);
    expect(own.result).toBe('O(N) works · O(N log N) works · O(N√N) TLE · O(N²) TLE');
  });

  it('constraints: which type holds the sum', () => {
    const q = SCENE_RECIPES['class-06/con-q'] as SceneRecipe;
    const q2 = SCENE_RECIPES['class-06/con-q2'] as SceneRecipe;
    const at = (r: SceneRecipe, key: string, v: OwnValues) => {
      const own = buildScene(r, scenes[key] as Scene, v);
      if ('error' in own) throw new Error(own.error);
      return own.result;
    };
    expect(at(q, 'class-06/con-q', { n: 1000, v: 1000000 })).toBe('sums 1 … 10⁹ → int is enough');
    expect(at(q, 'class-06/con-q', {})).toMatch(/→ needs long long$/);
    expect(at(q2, 'class-06/con-q2', { n: 1000000, v: 1e15 })).toMatch(/→ too big even for long long$/);
    expect(at(q2, 'class-06/con-q2', { n: 2, v: 1000 })).toMatch(/^sums −2,000 … 2,000 → int is enough$/);
  });
});
