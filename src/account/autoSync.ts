import { useSyncExternalStore } from 'react';
import { loadLessons } from '../lib/loadLessons';
import { getLessonProgress, mergeLessonBackup } from '../lib/progress';
import { canonicalId, loadRegistry } from '../lib/registry';
import { flattenSteps } from '../lib/steps';
import { readStorage, writeStorage } from '../lib/storage';
import { activeAccount, getProgress, updateProgress, type SolvedEntry } from '../progress/store';
import { accountClient } from './client';

const prefix = 'dsa-notebook:auto-sync:';
const changed = 'dsa-auto-sync-changed';

export function autoSyncEnabled(userId: string, practiceAccount: string) {
  return readStorage(prefix + userId) === practiceAccount;
}

export function setAutoSync(userId: string, practiceAccount: string, enabled: boolean) {
  writeStorage(prefix + userId, enabled ? practiceAccount : '');
  window.dispatchEvent(new Event(changed));
}

function subscribe(listener: () => void) {
  window.addEventListener(changed, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(changed, listener);
    window.removeEventListener('storage', listener);
  };
}

export function useAutoSync(userId: string | null, practiceAccount: string) {
  return useSyncExternalStore(subscribe,
    () => userId !== null && autoSyncEnabled(userId, practiceAccount), () => false);
}

interface PracticeRow {
  problem_id: string;
  done_at: string;
  day: string | null;
  how: SolvedEntry['how'];
}
interface LessonRow { lesson_id: string; step_id: string }
export interface SyncedSteps { practice: Set<string>; lessons: Set<string> }

const lessonKey = ({ lesson_id, step_id }: LessonRow) => JSON.stringify([lesson_id, step_id]);

export async function restoreAutoSync(user: string, scope: string, current: () => boolean): Promise<SyncedSteps> {
  if (!accountClient) throw new Error('Missing account connection');
  const client = accountClient;
  const registry = loadRegistry();
  if (!registry.ok) throw new Error('Could not load the problem sheet');
  const keys = new Set(registry.registry.classes.flatMap((group) => group.problems.map(canonicalId)));
  const lessons = new Map(loadLessons().lessons.map((lesson) => [lesson.id, flattenSteps(lesson).map(({ step }) => step.id)]));
  const pageSize = 500;

  async function restorePractice() {
    const rows: PracticeRow[] = [];
    for (let offset = 0; current(); offset += pageSize) {
      const { data, error } = await client.from('practice_backup')
        .select('problem_id,done_at,day,how').eq('user_id', user).eq('practice_account', scope)
        .order('problem_id').range(offset, offset + pageSize - 1).returns<PracticeRow[]>();
      if (error) throw error;
      rows.push(...data.filter((row) => keys.has(row.problem_id)));
      if (data.length < pageSize) break;
    }
    return rows;
  }
  async function restoreLessons() {
    const rows: LessonRow[] = [];
    for (let offset = 0; current(); offset += pageSize) {
      const { data, error } = await client.from('lesson_backup')
        .select('lesson_id,step_id').eq('user_id', user)
        .order('lesson_id').order('step_id').range(offset, offset + pageSize - 1).returns<LessonRow[]>();
      if (error) throw error;
      rows.push(...data.filter((row) => lessons.get(row.lesson_id)?.includes(row.step_id)));
      if (data.length < pageSize) break;
    }
    return rows;
  }
  const [practice, steps] = await Promise.all([restorePractice(), restoreLessons()]);
  if (!current()) return { practice: new Set(), lessons: new Set() };
  updateProgress((data) => {
    const missing = practice.filter((row) => !Object.hasOwn(data.solved, row.problem_id));
    if (!missing.length) return data;
    const restored = Object.fromEntries(missing.map((row) => [
      row.problem_id, { doneAt: new Date(row.done_at).toISOString(), day: row.day, how: row.how },
    ]));
    return { ...data, solved: { ...data.solved, ...restored } };
  });
  const groups = new Map<string, string[]>();
  for (const row of steps) {
    const group = groups.get(row.lesson_id) ?? [];
    group.push(row.step_id);
    groups.set(row.lesson_id, group);
  }
  for (const [id, viewed] of groups) mergeLessonBackup(id, viewed, lessons.get(id)?.at(-1));
  return { practice: new Set(practice.map((row) => row.problem_id)), lessons: new Set(steps.map(lessonKey)) };
}

export async function saveAutoSync(user: string, scope: string, synced: SyncedSteps, current: () => boolean) {
  if (!accountClient || !current() || activeAccount() !== scope) return;
  const client = accountClient;
  const registry = loadRegistry();
  if (!registry.ok) throw new Error('Could not load the problem sheet');
  const keys = new Set(registry.registry.classes.flatMap((group) => group.problems.map(canonicalId)));
  const practice = Object.entries(getProgress().solved)
    .filter(([id]) => keys.has(id) && !synced.practice.has(id))
    .map(([problem_id, row]) => ({
      user_id: user, practice_account: scope, problem_id, done_at: row.doneAt, day: row.day, how: row.how,
    }));
  const lessons = loadLessons().lessons.flatMap((lesson) => {
    const seen = new Set(getLessonProgress(lesson.id).seen);
    return flattenSteps(lesson)
      .map(({ step }) => ({ user_id: user, lesson_id: lesson.id, step_id: step.id }))
      .filter((row) => seen.has(row.step_id) && !synced.lessons.has(lessonKey(row)));
  });
  const results = await Promise.allSettled([
    (async () => {
      if (!practice.length) return;
      const { error } = await client.from('practice_backup').upsert(practice, {
        onConflict: 'user_id,practice_account,problem_id', ignoreDuplicates: true,
      });
      if (error) throw error;
      practice.forEach((row) => synced.practice.add(row.problem_id));
    })(),
    (async () => {
      if (!lessons.length) return;
      const { error } = await client.from('lesson_backup').upsert(lessons, {
        onConflict: 'user_id,lesson_id,step_id', ignoreDuplicates: true,
      });
      if (error) throw error;
      lessons.forEach((row) => synced.lessons.add(lessonKey(row)));
    })(),
  ]);
  const failed = results.find((result) => result.status === 'rejected');
  if (failed) throw failed.reason;
}
