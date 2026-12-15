// What this browser remembers about the guide: whether the first-visit welcome was answered, whether
// the lesson tour was finished or skipped, and whether the ? marks on lesson pages are on.
// The marks show only during the tour, or when the student turns them on with the Help button
// (they used to show by themselves until the tour was done: too many ? on a page that scrolls).
import { useSyncExternalStore } from 'react';

export const WELCOME_KEY = 'dsa-onboarding-done';
const GUIDE_KEY = 'dsa-guide';

interface GuideState { tourDone: boolean; marks: boolean | null }

function read(): GuideState {
  try {
    const raw = JSON.parse(localStorage.getItem(GUIDE_KEY) ?? '{}') as Partial<GuideState>;
    return { tourDone: raw.tourDone === true, marks: typeof raw.marks === 'boolean' ? raw.marks : null };
  } catch {
    return { tourDone: false, marks: null };
  }
}

let state = read();
const listeners = new Set<() => void>();
function save(next: GuideState) {
  state = next;
  try {
    localStorage.setItem(GUIDE_KEY, JSON.stringify(next));
  } catch {
    /* storage blocked: remembered until the page closes */
  }
  listeners.forEach((l) => l());
}

export function useGuideState() {
  const s = useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, () => state, () => state);
  return { tourDone: s.tourDone, marksOn: s.marks ?? false };
}

export const finishTour = () => save({ ...state, tourDone: true });
export const setMarks = (on: boolean) => save({ ...state, marks: on });

export function welcomeSeen(): boolean {
  try {
    return localStorage.getItem(WELCOME_KEY) === '1';
  } catch {
    return true;
  }
}
export function markWelcomeSeen() {
  try {
    localStorage.setItem(WELCOME_KEY, '1');
  } catch {
    /* storage blocked */
  }
}
