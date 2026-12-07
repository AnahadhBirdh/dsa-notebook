// GET /api/gfg-calendar?u=<username>&year=<yyyy> (PROMPTS-PART34.md, Phase 125): a GeeksforGeeks
// user's submissions per day for one year, from GFG's own practice API (the request behind the
// profile's "N Submissions in Year" heatmap: the submissions endpoint with
// requestType "getYearwiseUserSubmissions").
//   200 { "YYYY-MM-DD": count }   400 bad username or year · 405 not GET · 502 GFG failed
// No secrets. Usernames are never logged. Cached at the edge for 10 minutes.
import { queryValue, USERNAME, type ApiRequest, type ApiResponse } from './gfg-solved.js';

const GFG_API = 'https://practiceapi.geeksforgeeks.org/api/v1/user/problems/submissions/';
const TIMEOUT_MS = 10_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** GFG's answer → { day: count }; null when it isn't that shape (never guessed). */
export function gfgCalendar(body: unknown): Record<string, number> | null {
  const b = body as { status?: unknown; result?: unknown } | null;
  if (!b || b.status !== 'success') return null;
  // a year without submissions comes back as an empty list or object
  if (Array.isArray(b.result) && b.result.length === 0) return {};
  if (typeof b.result !== 'object' || b.result === null || Array.isArray(b.result)) return null;
  const out: Record<string, number> = {};
  for (const [day, n] of Object.entries(b.result as Record<string, unknown>)) {
    const count = Number(n);
    if (DAY.test(day) && Number.isInteger(count) && count > 0) out[day] = count;
  }
  return out;
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'Use GET.' });
    return;
  }
  const u = queryValue(req.query, 'u');
  const year = queryValue(req.query, 'year');
  if (!USERNAME.test(u) || !/^20\d{2}$/.test(year)) {
    res.status(400).json({ error: 'Invalid username or year.' });
    return;
  }
  try {
    const r = await fetch(GFG_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ handle: u, requestType: 'getYearwiseUserSubmissions', year, month: '' }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body: unknown = await r.json().catch(() => null);
    const days = r.ok ? gfgCalendar(body) : null;
    if (!days) {
      res.status(502).json({ error: r.status === 406 ? 'GeeksforGeeks has no user with that name.' : 'GeeksforGeeks gave an unexpected answer.' });
      return;
    }
    res.setHeader('Cache-Control', 's-maxage=600');
    res.status(200).json(days);
  } catch {
    res.status(502).json({ error: 'Could not reach GeeksforGeeks.' });
  }
}
