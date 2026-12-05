// Runs a scene: its kind's state machine over the beats (one state per beat), and each beat's
// narration with its {placeholders} filled from that state (docs/LEARN_MODE.md "Scenes").

import { formatSceneNumber } from '../lib/formatSceneNumber';
import { callStack } from './call-stack/machine';
import { gridFill } from './grid-fill/machine';
import { halvingRows } from './halving-rows/machine';
import { loopMachine } from './loop-machine/machine';
import { nestedRows } from './nested-rows/machine';
import { machine } from './machine/machine';
import { memory } from './memory/machine';
import { race } from './race/machine';
import { rangeMeter } from './range-meter/machine';
import { tray } from './tray/machine';
import type { KindSpec, Scene, SceneState, SceneValue } from './types';

export const KINDS: Record<string, KindSpec> = { 'loop-machine': loopMachine, race, machine, 'range-meter': rangeMeter, memory, tray, 'halving-rows': halvingRows, 'grid-fill': gridFill, 'call-stack': callStack, 'nested-rows': nestedRows };

const PLACEHOLDER = /\{([A-Za-z_][\w]*(?::[\w]+)?)\}/g;

/** The placeholders a narration uses ("count:0", "ticks"). */
export const placeholdersIn = (say: string) => [...say.matchAll(PLACEHOLDER)].map((m) => m[1] as string);

/** The text of a state value in narration. */
export function valueText(v: SceneValue | undefined): string {
  if (Array.isArray(v)) return v.map((x) => valueText(x)).join(', ');
  if (v !== null && typeof v === 'object') return '';
  if (typeof v === 'string' && /^-?\d{16,}$/.test(v)) return formatSceneNumber(BigInt(v));
  return formatSceneNumber(v as number | bigint | boolean | string | null | undefined);
}

export function fillSay(say: string, state: SceneState): string {
  return say.replace(PLACEHOLDER, (m, name: string) => (name in state ? valueText(state[name]) : m));
}

export interface SceneRun {
  states: SceneState[];
  says: string[];
}

/** The state after each beat and its filled-in narration. */
export function runScene(scene: Scene): SceneRun {
  const spec = KINDS[scene.kind];
  if (!spec) throw new Error(`unknown scene kind "${scene.kind}"`);
  let state = spec.initial(scene.params);
  const states: SceneState[] = [];
  const says: string[] = [];
  for (const beat of scene.beats) {
    state = spec.apply(state, beat, scene.params);
    states.push(state);
    says.push(fillSay(beat.say ?? '', state));
  }
  return { states, says };
}

/** A state as plain JSON (BigInt that fits a double as a number, a bigger one as text): the golden form. */
export function plainState(state: SceneState): Record<string, unknown> {
  const plain = (v: unknown): unknown => {
    if (typeof v === 'bigint') return v <= BigInt(Number.MAX_SAFE_INTEGER) && v >= -BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : v.toString();
    if (Array.isArray(v)) return v.map(plain);
    return v;
  };
  return Object.fromEntries(Object.entries(state).map(([k, v]) => [k, plain(v)]));
}
