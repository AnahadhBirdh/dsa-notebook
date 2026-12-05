// A place in the page another component renders into (the header's Ask slot, the stage head's view
// switch slot). The element is looked up by id; React re-checks it right after mounting, so a slot
// rendered in the same commit is found.
import { useSyncExternalStore } from 'react';

const noop = () => () => undefined;

export function useSlot(id: string): HTMLElement | null {
  return useSyncExternalStore(
    noop,
    () => document.getElementById(id),
    () => null,
  );
}
