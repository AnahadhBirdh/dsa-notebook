// Account actions shared by the pages and the menu: sign in / out, back up now, share with the batch.
import { accountClient, accountRedirectUrl } from './client';
import { restoreAutoSync, saveAutoSync, setAutoSync } from './autoSync';
import { activeAccount } from '../progress/store';
import { refreshBoard } from './useAccount';

export async function signInWithGoogle(): Promise<void> {
  if (!accountClient) throw new Error('Account setup is pending');
  const { error } = await accountClient.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: accountRedirectUrl(window.location) } });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  if (!accountClient) return;
  const { error } = await accountClient.auth.signOut({ scope: 'local' });
  if (error) throw error;
}

/** Merges the cloud backup into this browser, then backs up everything new (nothing is removed). */
export async function syncNow(userId: string): Promise<void> {
  const scope = activeAccount();
  const current = () => activeAccount() === scope;
  const synced = await restoreAutoSync(userId, scope, current);
  await saveAutoSync(userId, scope, synced, current);
}

/**
 * The `public` switch: true = classmates in your batch can see your profile and your score is on
 * the heap (turns on auto-sync and backs up first, because the board reads the backup); false =
 * hidden from classmates and the leaderboard.
 */
export async function setPublic(userId: string, on: boolean, inBatch: boolean): Promise<void> {
  if (!accountClient) throw new Error('Account setup is pending');
  const client = accountClient;
  if (on) {
    const { error } = await client.from('profiles').update({ is_public: true }).eq('id', userId);
    if (error) throw error;
    if (inBatch) {
      setAutoSync(userId, activeAccount(), true);
      await syncNow(userId);
      const share = await client.rpc('set_leaderboard_share', { account_scope: activeAccount() });
      if (share.error) throw share.error;
    }
  } else {
    const share = await client.rpc('set_leaderboard_share', { account_scope: null });
    if (share.error && inBatch) throw share.error;
    const { error } = await client.from('profiles').update({ is_public: false }).eq('id', userId);
    if (error) throw error;
  }
  refreshBoard();
}

export async function joinBatch(code: string): Promise<string | null> {
  if (!accountClient) throw new Error('Account setup is pending');
  const { data, error } = await accountClient.rpc('join_batch_with_code', { invite_code: code.trim() });
  if (error) throw error;
  refreshBoard();
  return typeof data === 'string' && data ? data : null;
}
