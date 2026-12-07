// Auto-sync on app open + the sync toast (PROMPTS-PART33.md, Phase 121). The sync code (and the
// problem sheet it needs) loads only when a GFG or LeetCode username is saved.
import { useEffect, useState } from 'react';
import { onSyncToast, toastLines } from '../../progress/toastBus';

/** True when a GFG or LeetCode username is saved (a cheap check, without loading the sheet). */
function hasUsername(): boolean {
  try {
    const ls = window.localStorage;
    // the active account id is "<gfg>|<leetcode>"; before Phase 127, the one store held the names
    const active = ls.getItem('dsa-progress-active');
    if (active !== null) return active !== '|';
    return /"(gfgUsername|leetcodeUsername)"\s*:\s*"[^"]+"/.test(ls.getItem('dsa-progress-v1') ?? '');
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
