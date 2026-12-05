// Learn-mode scenes (docs/LEARN_MODE.md "Scenes"): a scene is params + beats; its kind's state
// machine (plain TypeScript, no React) turns them into one state per beat. Components only draw
// states, and narration placeholders are filled from the same state, so words and picture agree.

export type SceneKind = 'loop-machine' | 'race' | 'machine' | 'range-meter' | 'memory' | 'tray' | 'halving-rows' | 'grid-fill' | 'call-stack' | 'nested-rows';

export interface Checkpoint {
  q: string;
  options: string[];
  correct: number;
  why: string;
  /** The beat to jump back to for "Watch that part again". */
  replayFrom: number;
}

export interface Beat {
  do: string;
  at?: string;
  who?: string;
  say?: string;
  args?: Record<string, unknown>;
  checkpoint?: Checkpoint;
  /** How long the beat's own motion lasts (default 1500 ms). */
  ms?: number;
  /** 1-based line of the scene's code that this beat is on (the Code view highlight). */
  line?: number;
}

export interface Scene {
  kind: SceneKind;
  params: Record<string, unknown>;
  beats: Beat[];
}

/** A state value: numbers, BigInt (sums), text, yes / no, lists of names, or nothing yet. */
export type SceneValue = number | bigint | boolean | string | null | string[] | SceneValue[] | { [k: string]: SceneValue };
export type SceneState = Record<string, SceneValue>;

export interface KindSpec {
  kind: SceneKind;
  /** Actions a beat may `do` ("focus" and "pause" are allowed for every kind). */
  actions: readonly string[];
  /** Anchor ids a beat may point `at` (patterns for `item:<name>`, `lane:<k>`). */
  anchors: readonly (string | RegExp)[];
  /** Problems with the params (empty: fine). */
  checkParams: (params: Record<string, unknown>) => string[];
  initial: (params: Record<string, unknown>) => SceneState;
  apply: (state: SceneState, beat: Beat, params: Record<string, unknown>) => SceneState;
}

export const COMMON_ACTIONS = ['focus', 'pause'] as const;
