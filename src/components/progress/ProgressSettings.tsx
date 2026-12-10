// My Progress settings (PROMPTS-PART33.md, Phase 121): the student's GeeksforGeeks and LeetCode
// usernames (this browser only) and "Sync now". Only the usernames are sent, to our own /api
// functions; progress never leaves the browser.
import { useId, useState, type FormEvent } from 'react';
import { runSync, USERNAME, type SyncResult } from '../../progress/sync';
import { resetAutoDetected, switchAccount, syncedLine, useProgress } from '../../progress/store';

export function ProgressSettings() {
  const progress = useProgress();
  const id = useId();
  const [gfg, setGfg] = useState(progress.gfgUsername ?? '');
  const [lc, setLc] = useState(progress.leetcodeUsername ?? '');
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const bad = (v: string) => v !== '' && !USERNAME.test(v.trim());
  const describe = (r: SyncResult) =>
    !r.ran
      ? 'Add a username to sync.'
      : [r.added ? `${r.added} new problem${r.added === 1 ? '' : 's'} found.` : r.failed.length ? '' : 'Up to date: nothing new.', ...r.failed.map((s) => `Couldn't complete sync with ${s}.`)].filter(Boolean).join(' ');

  const sync = async () => {
    setBusy(true);
    setStatus('Syncing…');
    const r = await runSync({ force: true });
    setStatus(describe(r));
    setBusy(false);
  };

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (bad(gfg) || bad(lc)) return;
    // other usernames = another account: its own progress, then a full sync (Phase 127)
    switchAccount(gfg.trim() || undefined, lc.trim() || undefined);
    void sync();
  };

  const reset = () => {
    if (!window.confirm('Clear the GeeksforGeeks and LeetCode solves found for this account and sync again? Problems you ticked yourself stay.')) return;
    resetAutoDetected();
    void sync();
  };

  const synced = syncedLine(progress);

  return (
    <form className="pp-card pp-settings" onSubmit={save} aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="pp-card__title">
        Auto-detect solved problems
      </h2>
      <p className="pp-note">Your usernames are used to fetch public GeeksforGeeks and LeetCode activity. Matching problems are ticked on your sheet.</p>
      <label className="pp-field">
        <span>GeeksforGeeks username</span>
        <input value={gfg} onChange={(e) => setGfg(e.target.value)} autoComplete="off" spellCheck={false} aria-invalid={bad(gfg)} aria-describedby={bad(gfg) ? `${id}-gfg-err` : undefined} />
        {bad(gfg) && (
          <small id={`${id}-gfg-err`} className="pp-err">
            Letters, digits, _ . - only (up to 40).
          </small>
        )}
      </label>
      <label className="pp-field">
        <span>LeetCode username</span>
        <input value={lc} onChange={(e) => setLc(e.target.value)} autoComplete="off" spellCheck={false} aria-invalid={bad(lc)} aria-describedby={bad(lc) ? `${id}-lc-err` : undefined} />
        {bad(lc) && (
          <small id={`${id}-lc-err`} className="pp-err">
            Letters, digits, _ . - only (up to 40).
          </small>
        )}
      </label>
      <div className="pp-actions">
        <button type="submit" className="pp-btn is-primary" disabled={busy || bad(gfg) || bad(lc)}>
          Save
        </button>
        <button type="button" className="pp-btn" onClick={() => void sync()} disabled={busy || (!progress.gfgUsername && !progress.leetcodeUsername)}>
          Sync now
        </button>
      </div>
      <p className="pp-status" aria-live="polite">
        {status}
      </p>
      {synced && <p className="pp-synced">{synced}</p>}
      {(progress.gfgUsername || progress.leetcodeUsername) && (
        <button type="button" className="pp-linkbtn" onClick={reset} disabled={busy}>
          Reset auto-detected for this account
        </button>
      )}
    </form>
  );
}
