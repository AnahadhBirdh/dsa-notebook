// GET /api/leetcode-calendar?u=<username> (PROMPTS-PART34.md, Phase 125): a LeetCode user's
// submissions per day for this year and last year, from the public GraphQL query
// matchedUser(username) { userCalendar(year) { submissionCalendar } }.
// submissionCalendar is a JSON string { "<unix seconds>": count }; each key is the start of a day in
// UTC (LeetCode's own day buckets), so it becomes that UTC date (a local conversion would move every
// day back by one west of UTC).
//   200 { "YYYY-MM-DD": count }   400 bad username · 405 not GET · 502 LeetCode failed
// No secrets. Usernames are never logged. Cached at the edge for 10 minutes.
import { queryValue, USERNAME, type ApiRequest, type ApiResponse } from './gfg-solved.js';

const LEETCODE_GRAPHQL = 'https://leetcode.com/graphql';
const TIMEOUT_MS = 10_000;
const QUERY = 'query cal($u: String!, $y: Int) { matchedUser(username: $u) { userCalendar(year: $y) { submissionCalendar } } }';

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

async function year(u: string, y: number): Promise<Record<string, number> | null> {
  const r = await fetch(LEETCODE_GRAPHQL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Referer: 'https://leetcode.com' },
    body: JSON.stringify({ query: QUERY, variables: { u, y } }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  return r.ok ? leetcodeCalendar(await r.json().catch(() => null)) : null;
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
    res.status(200).json({ ...b, ...a });
  } catch {
    res.status(502).json({ error: 'Could not reach LeetCode.' });
  }
}
