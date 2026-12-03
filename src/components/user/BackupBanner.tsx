// "Back up your notes?" (docs/MY_NOTES.md): after 10 new or changed notes since the last backup,
// a gentle banner offers the backup. "Later" hides it for this visit. Also says so when the
// browser's storage is full.
import { useState } from 'react';
import { useLocation } from 'react-router';
import { useUser } from '../../user/context';
import { backupJson, download } from '../../user/exportNotes';
import { changedSinceBackup, today } from '../../user/model';

export const BACKUP_AFTER = 10;

export function BackupBanner() {
  const { data, update, saveError } = useUser();
  const [later, setLater] = useState(false);
  const { pathname } = useLocation();
  const changed = changedSinceBackup(data);
  if (saveError === 'full' && pathname !== '/my') {
    return (
      <p className="yn-banner is-error" role="alert">
        Your browser's storage is full, so your last note could not be saved. Open My Notes → Export to download a backup.
      </p>
    );
  }
  if (later || changed < BACKUP_AFTER) return null;
  return (
    <div className="yn-banner" role="status">
      <span>
        <strong>Back up your notes?</strong> {changed} notes changed since your last backup, and browser storage can be cleared.
      </span>
      <span>
        <button
          type="button"
          className="yn-btn is-primary"
          onClick={() => {
            const next = { ...data, settings: { ...data.settings, lastBackupAt: new Date().toISOString() } };
            download(`dsa-notebook-notes-${today()}.json`, backupJson(next), 'application/json');
            update(() => next);
          }}
        >
          Back up now
        </button>{' '}
        <button type="button" className="yn-btn" onClick={() => setLater(true)}>
          Later
        </button>
      </span>
    </div>
  );
}
