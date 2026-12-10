// "You", worked out from this browser: solves (with the GFG / LeetCode calendars for the streak),
// finished lessons, points. Used by My profile, the header menu, and the leaderboard / classmate
// pages when you haven't shared a score yet.
import { getLessonProgress, lastVisitedStep, useProgressVersion } from '../lib/progress';
import { loadRegistry } from '../lib/registry';
import { badges, recentSolves, type Badge } from '../progress/stats';
import { combinedActivity, maxStreakOf, streakOf, useCalendars } from '../progress/calendar';
import { useProgress, type ProgressData } from '../progress/store';
import { POINTS, type Difficulty, type Sheet } from './board';
import { CHAPTERS } from './chapters';
import { useCourse, type CourseIndex } from './useAccount';
import type { LogEntry } from '../components/account/parts';

export interface Mine {
  progress: ProgressData;
  activity: Map<string, number>;
  solved: Set<string>;
  counts: Record<Difficulty, number>;
  points: number;
  streak: number;
  best: number;
  /** Lesson ids finished in this browser. */
  lessonsDone: string[];
  /** Chapters with a finished lesson (the rings on the route map). */
  ringed: Set<string>;
  here: string | null;
  log: LogEntry[];
  badges: Badge[];
}

const classShort = (title: string) => title.split(':')[0]?.trim() ?? title;

export function logEntries(data: ProgressData, sheet: Sheet, n = 6): LogEntry[] {
  const registry = loadRegistry();
  if (!registry.ok) return [];
  return recentSolves(data, registry.registry, n).flatMap((r) => {
    const e = sheet.byKey.get(r.key);
    if (!e) return [];
    const site = r.how === 'self' ? 'ticked' : r.how === 'leetcode' ? 'leetcode' : 'gfg';
    return [{ key: r.key, name: r.name, meta: `${site} · ${e.difficulty} · ${classShort(r.classTitle)}`, difficulty: e.difficulty, when: r.doneAt }];
  });
}

export function hereOf(data: ProgressData, sheet: Sheet, course: CourseIndex): string | null {
  let best: { at: string; chapter: string } | null = null;
  for (const [key, e] of Object.entries(data.solved)) {
    const s = sheet.byKey.get(key);
    if (s && (!best || e.doneAt > best.at)) best = { at: e.doneAt, chapter: s.chapter.id };
  }
  if (best) return best.chapter;
  const last = lastVisitedStep();
  return last ? course.lessonChapters.get(last.lessonId)?.id ?? CHAPTERS[0]?.id ?? null : null;
}

export function useMine(now: Date): Mine | null {
  const course = useCourse();
  const progress = useProgress();
  const calendars = useCalendars();
  useProgressVersion();
  const registry = loadRegistry();
  const sheet = course.sheet;
  if (!sheet || !registry.ok) return null;
  const activity = combinedActivity(progress, calendars);
  const solved = new Set(Object.keys(progress.solved).filter((k) => sheet.byKey.has(k)));
  const counts = { easy: 0, medium: 0, hard: 0 };
  for (const k of solved) counts[sheet.byKey.get(k)!.difficulty] += 1;
  const streak = streakOf(activity, now);
  const lessonsDone = [...course.lessonSteps.keys()].filter((id) => getLessonProgress(id).completed);
  return {
    progress,
    activity,
    solved,
    counts,
    points: counts.easy * POINTS.easy + counts.medium * POINTS.medium + counts.hard * POINTS.hard,
    streak,
    best: Math.max(streak, maxStreakOf(activity)),
    lessonsDone,
    ringed: new Set(lessonsDone.flatMap((id) => course.lessonChapters.get(id)?.id ?? [])),
    here: hereOf(progress, sheet, course),
    log: logEntries(progress, sheet),
    badges: badges(progress, registry.registry, now, activity),
  };
}
