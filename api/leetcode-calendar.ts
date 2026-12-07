// GET /api/leetcode-calendar?u=<username> (PROMPTS-PART34.md, Phase 125): a LeetCode user's
// submissions per day for this year and last year, from the public GraphQL query
// matchedUser(username) { userCalendar(year) { submissionCalendar } }.
// submissionCalendar is a JSON string { "<unix seconds>": count }; each key is the start of a day in
// UTC (LeetCode's own day buckets), so it becomes that UTC date (a local conversion would move every
// day back by one west of UTC).
// It also returns the profile's public total of accepted problems (submitStatsGlobal, "All"),
// shown on My Progress as "Your LeetCode profile says N solved in total" (Phase 129).
//   200 { days: { "YYYY-MM-DD": count }, totalSolved: number | null }
//   400 bad username · 405 not GET · 502 LeetCode failed
// No secrets. Usernames are never logged. Cached at the edge for 10 minutes.
import { queryValue, USERNAME, type ApiRequest, type ApiResponse } from './gfg-solved.js';

const LEETCODE_GRAPHQL = 'https://leetcode.com/graphql';
const TIMEOUT_MS = 10_000;
const QUERY = 'query cal($u: String!, $y: Int) { matchedUser(username: $u) { userCalendar(year: $y) { submissionCalendar } submitStatsGlobal { acSubmissionNum { difficulty count } } } }';

/** The profile's total accepted ("All"); null when the answer doesn't have it. */
export function leetcodeTotal(body: unknown): number | null {
  const list = (body as { data?: { matchedUser?: { submitStatsGlobal?: { acSubmissionNum?: unknown } } | null } } | null)?.data?.matchedUser?.submitStatsGlobal?.acSubmissionNum;
  if (!Array.isArray(list)) return null;
  const all = list.find((x) => (x as { difficulty?: unknown })?.difficulty === 'All') as { count?: unknown } | undefined;
  return typeof all?.count === 'number' && Number.isInteger(all.count) && all.count >= 0 ? all.count : null;
}

/** One year's answer → { day: count }; null when it isn't that shape (or the user doesn't exist). */
export function leetcodeCalendar(body: unknown): Record<string, number> | null {
  const raw = (body as { data?: { matchedUser?: { userCalendar?: { submissionCalendar?: unknown } } | null } } | null)?.data?.matchedUser?.userCalendar?.submissionCalendar;
  if (typeof raw !== 'string') return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) return null;
  const out: Record<string, number> = {};
  for (const [secs, n] of Object.entries(parsed as Record<string, unknown>)) {
    const t = Number(secs);
    const count = Number(n);
    if (!Number.isFinite(t) || !Number.isInteger(count) || count <= 0) continue;
    const day = new Date(t * 1000).toISOString().slice(0, 10);
    out[day] = (out[day] ?? 0) + count;
  }
  return out;
}

async function year(u: string, y: number): Promise<{ days: Record<string, number>; total: number | null } | null> {
  const r = await fetch(LEETCODE_GRAPHQL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Referer: 'https://leetcode.com' },
    body: JSON.stringify({ query: QUERY, variables: { u, y } }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!r.ok) return null;
  const body: unknown = await r.json().catch(() => null);
  const days = leetcodeCalendar(body);
  return days ? { days, total: leetcodeTotal(body) } : null;
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'Use GET.' });
    return;
  }
  const u = queryValue(req.query, 'u');
  if (!USERNAME.test(u)) {
    res.status(400).json({ error: 'Invalid username.' });
    return;
  }
  try {
    const now = new Date().getUTCFullYear();
    const [a, b] = await Promise.all([year(u, now), year(u, now - 1)]);
    if (!a || !b) {
      res.status(502).json({ error: 'LeetCode gave an unexpected answer (is the username right?).' });
      return;
    }
    res.setHeader('Cache-Control', 's-maxage=600');
    res.status(200).json({ days: { ...b.days, ...a.days }, totalSolved: a.total ?? b.total });
  } catch {
    res.status(502).json({ error: 'Could not reach LeetCode.' });
  }
}
