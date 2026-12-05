// Learn / Revise (docs/LEARN_MODE.md "Modes"): Learn (the default) opens a step with a scene on
// See it, asks checkpoints and shows the theory card under the title; Revise opens on Notes view,
// shows checkpoint answers directly and puts theory links in a small chip. Remembered in
// localStorage (always in try/catch, via readStorage / writeStorage).

import { useSyncExternalStore } from 'react';
import { readStorage, writeStorage } from './storage';

export type LearnMode = 'learn' | 'revise';
export const MODE_KEY = 'dsa-notebook:mode:v1';

const listeners = new Set<() => void>();

export function getMode(): LearnMode {
  return readStorage(MODE_KEY) === 'revise' ? 'revise' : 'learn';
}

export function setMode(mode: LearnMode): void {
  writeStorage(MODE_KEY, mode);
  for (const l of listeners) l();
}

export function useLearnMode(): LearnMode {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getMode,
    () => 'learn',
  );
}
