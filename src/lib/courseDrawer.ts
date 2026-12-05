// The course sidebar as a drawer on phones (< 760px, docs/UI_V2.md section 2): open / closed.
import { useSyncExternalStore } from 'react';

let open = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function toggleCourseDrawer() {
  open = !open;
  emit();
}

export function closeCourseDrawer() {
  if (!open) return;
  open = false;
  emit();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useCourseDrawer(): boolean {
  return useSyncExternalStore(subscribe, () => open, () => open);
}
