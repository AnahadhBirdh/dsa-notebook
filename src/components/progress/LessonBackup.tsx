import { useEffect, useRef, useState } from 'react';
import { accountClient } from '../../account/client';
import { loadLessons } from '../../lib/loadLessons';
import { getLessonProgress, mergeLessonBackup } from '../../lib/progress';
import { flattenSteps } from '../../lib/steps';

interface LessonRow {
  lesson_id: string;
  step_id: string;
}

function lessonIndex() {
  return new Map(loadLessons().lessons.map((lesson) => [
    lesson.id,
    flattenSteps(lesson).map(({ step }) => step.id),
  ]));
}

export function LessonBackup({ userId }: { userId: string }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function save() {
    if (!accountClient || busy) return;
    const rows = [...lessonIndex()].flatMap(([lesson_id, steps]) => {
      const viewed = new Set(getLessonProgress(lesson_id).seen);
      return steps.filter((step) => viewed.has(step)).map((step_id) => ({ user_id: userId, lesson_id, step_id }));
    });
    if (!rows.length) {
      setStatus('Open a lesson step first, then back it up here.');
      return;
    }
    setBusy(true);
    setStatus('');
    try {
      const { error } = await accountClient.from('lesson_backup').upsert(rows, {
        onConflict: 'user_id,lesson_id,step_id',
        ignoreDuplicates: true,
      });
      if (error) throw error;
      if (mounted.current) setStatus(`Backup complete. It includes ${rows.length} viewed ${rows.length === 1 ? 'step' : 'steps'} from this browser.`);
    } catch {
      if (mounted.current) setStatus('Backup failed. Your progress is still on this device.');
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  async function restore() {
    if (!accountClient || busy) return;
    setBusy(true);
    setStatus('');
    try {
      const stepsByLesson = lessonIndex();
      const restored = new Map<string, Set<string>>();
      const pageSize = 500;
      for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await accountClient.from('lesson_backup')
          .select('lesson_id,step_id').eq('user_id', userId)
          .order('lesson_id').order('step_id').range(offset, offset + pageSize - 1).returns<LessonRow[]>();
        if (error) throw error;
        if (!mounted.current) return;
        for (const { lesson_id, step_id } of data) {
          if (!stepsByLesson.get(lesson_id)?.includes(step_id)) continue;
          const set = restored.get(lesson_id) ?? new Set<string>();
          set.add(step_id);
          restored.set(lesson_id, set);
        }
        if (data.length < pageSize) break;
      }
      let added = 0;
      for (const [lessonId, steps] of restored) {
        added += mergeLessonBackup(lessonId, [...steps], stepsByLesson.get(lessonId)?.at(-1));
      }
      setStatus(added ? `Restored ${added} viewed ${added === 1 ? 'step' : 'steps'}.` : 'No new lesson steps to restore.');
    } catch {
      if (mounted.current) setStatus('Restore failed. Your existing progress is still here.');
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <section className="account-sheet">
      <h2 className="account-sheet__tab">lessons · cloud backup</h2>
      <p>Save your viewed lesson steps to this Google account. Restore adds missing steps to this browser.</p>
      <div className="account-actions">
        <button type="button" disabled={busy} onClick={() => void save()}>Back up lesson progress</button>
        <button type="button" disabled={busy} onClick={() => void restore()}>Restore lesson progress</button>
      </div>
      {(busy || status) && <p role="status">{busy ? 'Working…' : status}</p>}
    </section>
  );
}
