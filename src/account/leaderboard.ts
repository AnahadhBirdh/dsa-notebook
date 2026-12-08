import { accountClient } from './client';

export type LeaderboardEntry = { name: string; solved: number; is_you: boolean; position: number };
export type BatchLeaderboard = { batch: string | null; sharing: boolean; entries: LeaderboardEntry[] };

export type ScorePeriod = 'all' | 'week' | 'month';

export function scorePeriod(value: string | null): ScorePeriod {
  return value === 'week' || value === 'month' ? value : 'all';
}

export async function loadBatchLeaderboard(period: ScorePeriod = 'all'): Promise<BatchLeaderboard> {
  if (!accountClient) throw new Error('Account setup is pending');
  const { data, error } = await (period === 'all'
    ? accountClient.rpc('my_batch_leaderboard')
    : accountClient.rpc('my_batch_leaderboard_period', { score_period: period }));
  if (error || !data || !Array.isArray(data.entries)) throw new Error('Invalid leaderboard response');
  return data as BatchLeaderboard;
}

export function classmatePath(entry: LeaderboardEntry, period: ScorePeriod = 'all') {
  const search = new URLSearchParams({ name: entry.name, rank: String(entry.position) });
  if (period !== 'all') search.set('period', period);
  if (entry.is_you) search.set('self', '1');
  return '/classmate?' + search.toString();
}

export function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join('') || '–';
}
