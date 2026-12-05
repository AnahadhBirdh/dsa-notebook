// The lesson's current animation (docs/UI_V2.md sections 2–4): the animated diagram or scene on the
// step registers here, so the page can play / pause it with Space and the step strip can fill the
// current step's segment with its beats. One player at a time: the newest one mounted wins.

import { useSyncExternalStore } from 'react';

export interface PlayerState {
  frame: number;
  count: number;
  playing: boolean;
}

interface Player {
  id: number;
  state: PlayerState;
  toggle: () => void;
}

let players: Player[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Registers a player; returns its id (to update and unregister). */
export function registerPlayer(toggle: () => void, state: PlayerState): number {
  const id = nextId++;
  players = [...players, { id, state, toggle }];
  emit();
  return id;
}

export function updatePlayer(id: number, toggle: () => void, state: PlayerState) {
  const p = players.find((x) => x.id === id);
  if (!p) return;
  if (p.state.frame === state.frame && p.state.count === state.count && p.state.playing === state.playing && p.toggle === toggle) return;
  players = players.map((x) => (x.id === id ? { id, state, toggle } : x));
  emit();
}

export function unregisterPlayer(id: number) {
  players = players.filter((x) => x.id !== id);
  emit();
}

/** Space on the lesson page: play / pause the current animation. False when there is none. */
export function togglePlayer(): boolean {
  const p = players.at(-1);
  if (!p || p.state.count <= 1) return false;
  p.toggle();
  return true;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const snapshot = () => players.at(-1)?.state ?? null;

/** The current animation's frame / count (null: the step has none). */
export function usePlayerState(): PlayerState | null {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
