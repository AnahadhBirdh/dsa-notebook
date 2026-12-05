// Learn-mode scene golden (docs/LEARN_MODE.md "Validation"): for every scene beat in
// tests/scene-golden.json (made by the reference script), the state machine's state after that beat
// (numbers exactly; BigInt as text when it does not fit a double) and the filled-in narration must be
// the same. 0 differences allowed. Part of `npm run check:learn`.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { plainState, runScene } from '../src/scenes/engine';
import type { Scene } from '../src/scenes/types';

interface GoldenBeat {
  beat: number;
  do: string;
  at?: string;
  say: string;
  /** null: a beat that changes nothing (a pause) */
  state: Record<string, unknown> | null;
}

/** The home showcase's scenes (docs/HOME_V2_3.md): beat count, final counter value and final sentence. */
interface HomeGolden {
  beats: number;
  counter: Record<string, number>;
  say: string;
}

const all = JSON.parse(readFileSync(join(process.cwd(), 'tests', 'scene-golden.json'), 'utf8')) as Record<string, GoldenBeat[] | HomeGolden>;
const golden = Object.fromEntries(Object.entries(all).filter(([k]) => !k.startsWith('home/'))) as Record<string, GoldenBeat[]>;
const homeGolden = Object.entries(all).filter(([k]) => k.startsWith('home/')) as [string, HomeGolden][];
const showcase = JSON.parse(readFileSync(join(process.cwd(), 'src', 'home', 'showcase.json'), 'utf8')) as { scenes: { id: string; scene?: Scene }[] };
const learnDir = join(process.cwd(), 'src', 'learn');
const scenes = new Map<string, Scene>();
for (const f of readdirSync(learnDir).filter((x) => x.endsWith('.json'))) {
  const file = JSON.parse(readFileSync(join(learnDir, f), 'utf8')) as { lesson: string; steps: Record<string, { scene?: Scene }> };
  for (const [step, entry] of Object.entries(file.steps)) if (entry.scene) scenes.set(`${file.lesson}/${step}`, entry.scene);
}

let beats = 0;
let differences = 0;

describe('scene golden', () => {
  it.each(Object.entries(golden))('%s', (key, want) => {
    const scene = scenes.get(key);
    expect(scene, `no scene for ${key}`).toBeDefined();
    const run = runScene(scene as Scene);
    const problems: string[] = [];
    if (run.states.length !== want.length) problems.push(`${run.states.length} beats, the golden has ${want.length}`);
    want.forEach((g, k) => {
      beats++;
      const state = plainState(run.states[k] ?? {});
      for (const [name, value] of Object.entries(g.state ?? {})) {
        if (JSON.stringify(state[name]) !== JSON.stringify(value)) problems.push(`beat ${k} ${name}: ${JSON.stringify(state[name])} (golden ${JSON.stringify(value)})`);
      }
      if (run.says[k] !== g.say) problems.push(`beat ${k} say: ${JSON.stringify(run.says[k])} (golden ${JSON.stringify(g.say)})`);
      if (scene?.beats[k]?.do !== g.do) problems.push(`beat ${k} do: ${scene?.beats[k]?.do} (golden ${g.do})`);
    });
    differences += problems.length;
    expect(problems).toEqual([]);
  });
  it.each(homeGolden)('%s', (key, want) => {
    const scene = showcase.scenes.find((s) => `home/${s.id}` === key)?.scene;
    expect(scene, `no showcase scene for ${key}`).toBeDefined();
    const run = runScene(scene as Scene);
    const last = plainState(run.states[run.states.length - 1] ?? {});
    const problems: string[] = [];
    if (run.states.length !== want.beats) problems.push(`${run.states.length} beats, the golden has ${want.beats}`);
    for (const [name, value] of Object.entries(want.counter)) if (last[name] !== value) problems.push(`final ${name}: ${JSON.stringify(last[name])} (golden ${value})`);
    if (run.says[run.says.length - 1] !== want.say) problems.push(`final say: ${JSON.stringify(run.says[run.says.length - 1])}`);
    differences += problems.length;
    expect(problems).toEqual([]);
  });
  afterAll(() => {
    process.stdout.write(`\nScene golden: ${Object.keys(golden).length} scenes, ${beats} beats, ${homeGolden.length} home scenes, ${differences} differences\n`);
  });
});
