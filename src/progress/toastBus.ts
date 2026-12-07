// The sync toast's message bus (PROMPTS-PART33.md, Phase 121): tiny and dependency-free, so the app
// shell can show toasts without loading the problem sheet.
export interface SyncToastInfo {
  added: number;
  failed: string[];
  streak: number;
}

const listeners = new Set<(t: SyncToastInfo) => void>();

export function onSyncToast(l: (t: SyncToastInfo) => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function emitSyncToast(t: SyncToastInfo): void {
  listeners.forEach((l) => l(t));
}

/** The toast lines: new solves first, then one line per site that couldn't be reached. */
export function toastLines(t: SyncToastInfo): string[] {
  const lines: string[] = [];
  // no "streak 0 days" (a solve found today with an old date doesn't start a streak)
  if (t.added > 0) lines.push(`${t.streak > 0 ? '🔥 ' : ''}${t.added} new problem${t.added === 1 ? '' : 's'} detected${t.streak > 0 ? ` — streak ${t.streak} day${t.streak === 1 ? '' : 's'}` : ''}`);
  for (const site of t.failed) lines.push(`Couldn't reach ${site} right now`);
  return lines;
}
