// Auto-sync on app open + the sync toast (PROMPTS-PART33.md, Phase 121). The sync code (and the
// problem sheet it needs) loads only when a GFG or LeetCode username is saved.
import { useEffect, useState } from 'react';
import { onSyncToast, toastLines } from '../../progress/toastBus';

const STORAGE_KEY = 'dsa-progress-v1';

/** True when saved progress has a GFG or LeetCode username (a cheap check, no parsing of solves). */
function hasUsername(): boolean {
  try {
    return /"(gfgUsername|leetcodeUsername)"\s*:\s*"[^"]+"/.test(window.localStorage.getItem(STORAGE_KEY) ?? '');
  } catch {
    return false;
  }
}

export function SyncHost() {
  const [lines, setLines] = useState<string[]>([]);

  useEffect(() => {
    if (!hasUsername()) return;
    void import('../../progress/sync').then((m) => m.runSync());
  }, []);

  useEffect(
    () =>
      onSyncToast((t) => {
        const next = toastLines(t);
        if (next.length) setLines(next);
      }),
    [],
  );

  useEffect(() => {
    if (!lines.length) return;
    const id = window.setTimeout(() => setLines([]), 6000);
    return () => window.clearTimeout(id);
  }, [lines]);

  return (
    <div className="sync-toast-host" aria-live="polite">
      {lines.length > 0 && (
        <div className="sync-toast" role="status">
          {lines.map((l) => (
            <p key={l}>{l}</p>
          ))}
          <button type="button" className="sync-toast__close" aria-label="Close" onClick={() => setLines([])}>
            ×
          </button>
        </div>
      )}
    </div>
  );
}
