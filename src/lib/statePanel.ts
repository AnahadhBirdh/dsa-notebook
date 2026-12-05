// The live state panel (docs/UI_V2.md section 5): one panel in the step column; the step's diagram
// or scene supplies its rows (Variables on code steps, the memory zones, the tray's cases …).
// A row with `onPick` is a button ("Tap a row to load it").

import { useEffect, useSyncExternalStore } from 'react';

export interface StateRow {
  key: string;
  label: string;
  value: string;
  /** A verdict pill: "works" / "TLE" / "might fail or pass" … (tone picks its colour). */
  pill?: { text: string; tone: 'good' | 'bad' | 'warn' | 'neutral' };
  current?: boolean;
  /** Changed in this frame (purple "changed" mark, like the Variables panel). */
  changed?: boolean;
  onPick?: () => void;
}

export interface StatePanelData {
  title: string;
  context?: string;
  rows: StateRow[];
  /** A line under the rows ("Tap a row to load it into the tray."). */
  hint?: string;
}

let current: { owner: number; data: StatePanelData } | null = null;
let nextOwner = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const snapshot = () => current?.data ?? null;

export function useStatePanelData(): StatePanelData | null {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** A diagram fills the panel while it is mounted (null: nothing to show). */
export function useProvideStatePanel(data: StatePanelData | null) {
  useEffect(() => {
    if (!data) return;
    const owner = nextOwner++;
    current = { owner, data };
    emit();
    return () => {
      if (current?.owner === owner) {
        current = null;
        emit();
      }
    };
  }, [data]);
}
