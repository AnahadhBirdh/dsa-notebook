// GET /api/leetcode-recent?u=<username> (PROMPTS-PART33.md, Phase 121): a LeetCode user's last 20
// accepted submissions, from LeetCode's public GraphQL query recentAcSubmissionList.
//   200 [{ slug, timestamp }]   timestamp = seconds since 1970 (UTC), as LeetCode gives it
//   400 bad username · 405 not GET · 502 LeetCode unreachable / unexpected answer (short message)
// No secrets. Usernames are never logged. Cached at the edge for 5 minutes.
import { queryValue, USERNAME, type ApiRequest, type ApiResponse } from './gfg-solved.js';

const LEETCODE_GRAPHQL = 'https://leetcode.com/graphql';
const TIMEOUT_MS = 10_000;
const QUERY = 'query recentAc($u: String!, $limit: Int!) { recentAcSubmissionList(username: $u, limit: $limit) { titleSlug timestamp } }';

/** LeetCode's answer → [{ slug, timestamp }]; null when it isn't that shape (never guessed). */
export function leetcodeRecent(body: unknown): { slug: string; timestamp: number }[] | null {
  const list = (body as { data?: { recentAcSubmissionList?: unknown } } | null)?.data?.recentAcSubmissionList;
  if (!Array.isArray(list)) return null;
  const out: { slug: string; timestamp: number }[] = [];
  for (const s of list) {
    const slug = (s as { titleSlug?: unknown } | null)?.titleSlug;
    const ts = Number((s as { timestamp?: unknown } | null)?.timestamp);
    if (typeof slug === 'string' && slug && Number.isFinite(ts) && ts > 0) out.push({ slug: slug.toLowerCase(), timestamp: ts });
  }
  return out;
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.setHeader('Cache-Control', 'no-store');
    res.status(405).json({ error: 'Use GET.' });
    return;
  }
  const u = queryValue(req.query, 'u');
  if (!USERNAME.test(u)) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(400).json({ error: 'Invalid username.' });
    return;
  }
  try {
    const r = await fetch(LEETCODE_GRAPHQL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Referer: 'https://leetcode.com' },
      body: JSON.stringify({ query: QUERY, variables: { u, limit: 20 } }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body: unknown = await r.json().catch(() => null);
    const list = r.ok ? leetcodeRecent(body) : null;
    if (!list) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(502).json({ error: 'LeetCode gave an unexpected answer (is the username right?).' });
      return;
    }
    res.setHeader('Cache-Control', 's-maxage=300');
    res.status(200).json(list);
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'Could not reach LeetCode.' });
  }
}
