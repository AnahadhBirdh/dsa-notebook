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

const golden = JSON.parse(readFileSync(join(process.cwd(), 'tests', 'scene-golden.json'), 'utf8')) as Record<string, GoldenBeat[]>;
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
  afterAll(() => {
    process.stdout.write(`\nScene golden: ${Object.keys(golden).length} scenes, ${beats} beats, ${differences} differences\n`);
  });
});
