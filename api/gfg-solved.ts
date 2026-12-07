// GET /api/gfg-solved?u=<username> (PROMPTS-PART33.md, Phase 121): the problems a GeeksforGeeks user
// has solved, from GFG's own practice API (the request the public profile page makes:
// POST practiceapi.geeksforgeeks.org/api/v1/user/problems/submissions/). No third-party mirrors.
//   200 [{ slug, date? }]   slug = the part after /problems/ in the link ("number-of-factors1435"),
//                           date = the day GFG shows for the solve ("2026-02-18"), when it has one
//   400 bad username · 405 not GET · 502 GFG unreachable / unexpected answer (short message)
// No secrets. Usernames are never logged. Cached at the edge for 10 minutes.

export interface ApiRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
}

export interface ApiResponse {
  status(code: number): ApiResponse;
  json(body: unknown): void;
  setHeader(name: string, value: string): void;
}

export const USERNAME = /^[A-Za-z0-9_.-]{1,40}$/;
const GFG_API = 'https://practiceapi.geeksforgeeks.org/api/v1/user/problems/submissions/';
const TIMEOUT_MS = 10_000;

/** One query value as a string ("" when missing or repeated). */
export function queryValue(q: ApiRequest['query'], name: string): string {
  const v = q?.[name];
  return typeof v === 'string' ? v : '';
}

/**
 * GFG's answer → solved problems. Its `result` groups them by difficulty:
 * { result: { Easy: { "<id>": { slug, pname, lang, user_subtime: "2026-02-18 04:38:11" } }, … } }.
 * `date` = the day part of user_subtime when GFG gives one (GFG's own clock, India time).
 * null: not that shape (treated as an error, never guessed).
 */
export function gfgSolved(body: unknown): { slug: string; date?: string }[] | null {
  if (typeof body !== 'object' || body === null) return null;
  const b = body as { status?: unknown; result?: unknown };
  if (b.status !== 'success' || typeof b.result !== 'object' || b.result === null) return null;
  const out = new Map<string, { slug: string; date?: string }>();
  for (const group of Object.values(b.result as Record<string, unknown>)) {
    if (typeof group !== 'object' || group === null) continue;
    for (const p of Object.values(group as Record<string, unknown>)) {
      const r = p as { slug?: unknown; user_subtime?: unknown } | null;
      if (typeof r?.slug !== 'string' || !r.slug) continue;
      const m = typeof r.user_subtime === 'string' ? /^(\d{4}-\d{2}-\d{2})/.exec(r.user_subtime) : null;
      out.set(r.slug.toLowerCase(), m ? { slug: r.slug.toLowerCase(), date: m[1] as string } : { slug: r.slug.toLowerCase() });
    }
  }
  return [...out.values()];
}

/** Only the slugs (kept for older callers and tests). */
export function gfgSlugs(body: unknown): string[] | null {
  return gfgSolved(body)?.map((x) => x.slug) ?? null;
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
    const r = await fetch(GFG_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ handle: u, requestType: '', year: '', month: '' }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body: unknown = await r.json().catch(() => null);
    const solved = r.ok ? gfgSolved(body) : null;
    if (!solved) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(502).json({ error: r.status === 406 ? 'GeeksforGeeks has no user with that name.' : 'GeeksforGeeks gave an unexpected answer.' });
      return;
    }
    res.setHeader('Cache-Control', 's-maxage=600');
    res.status(200).json(solved);
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'Could not reach GeeksforGeeks.' });
  }
}
