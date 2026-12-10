// A fake Supabase for screenshots and tests of the account pages: no real project, no network.
// installMock(page, { signedIn, inBatch, sharing, newRpc }) before page.goto().
import { readFileSync } from 'node:fs';

export const MOCK_URL = 'http://mock.supabase.test';
// 8 × 8 pictures: yours (green), and three classmate colours
const PNGS = [
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFklEQVR4XmOc/TCWARtgwirKwDBIJQB1KwHpNQ4qcwAAAABJRU5ErkJggg==',
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFklEQVR4XmPMiXnOgA0wYRVlYBikEgBT9gG/M1lJsgAAAABJRU5ErkJggg==',
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFklEQVR4XmP8MC2AARtgwirKwDBIJQBzOwHmoGRlbQAAAABJRU5ErkJggg==',
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFklEQVR4XmMMWHWHARtgwirKwDBIJQByDwHmeAEbHAAAAABJRU5ErkJggg==',
];
const fixture = JSON.parse(readFileSync(new URL('./batch-fixture.json', import.meta.url), 'utf8'));
const ME = fixture.people.find((p) => p.name === 'Anahadh Birdh');

export async function installMock(page, opts = {}) {
  const { signedIn = true, inBatch = true, sharing = true, newRpc = true, isPublic = true, localSolves = true, photos = true } = opts;
  // profile photos: two classmates have one; yours starts empty (the test uploads it)
  let myAvatar = null;
  const avatarOf = (p, i) => (photos && p.key !== ME.key && i % 3 === 0 ? `${p.key}/avatar?v=1` : p.key === ME.key ? myAvatar : null);
  const now = Math.floor(Date.now() / 1000);
  const user = { id: ME.key, aud: 'authenticated', role: 'authenticated', email: 'anahadh@example.com',
    user_metadata: { full_name: 'Anahadh Birdh' }, app_metadata: { provider: 'google' } };
  const session = { access_token: 'h.' + Buffer.from(JSON.stringify({ sub: ME.key, exp: now + 3600 })).toString('base64url') + '.s',
    refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, user };
  const progress = { version: 1, solved: Object.fromEntries(ME.problems.map((p) => [p.id, {
    doneAt: (p.day ?? '2026-08-01') + 'T10:00:00.000Z', day: p.day, how: p.day ? 'leetcode' : 'gfg-import' }])),
    gfgUsername: 'anahadh', leetcodeUsername: 'AnahadhBirdh', lastSuccessfulSyncAt: Date.now() - 2 * 3600e3 };
  await page.addInitScript(([s, signed, prog, lessons, local]) => {
    try {
      localStorage.setItem('dsa-onboarding-done', '1');
      if (signed) localStorage.setItem('sb-mock-auth-token', JSON.stringify(s));
      if (local && !localStorage.getItem('dsa-progress-active')) {
        localStorage.setItem('dsa-progress-active', 'anahadh|anahadhbirdh');
        localStorage.setItem('dsa-progress-v1::anahadh|anahadhbirdh', JSON.stringify(prog));
        for (const [id, n] of Object.entries(lessons)) localStorage.setItem('dsa-notebook:progress:' + id, JSON.stringify({ seen: Array.from({ length: n }, (_, i) => 'x' + i), completed: false }));
      }
    } catch { /* ignore */ }
  }, [session, signedIn, progress, ME.lessons, localSolves]);

  const shared = (p) => p.key !== ME.key || sharing;
  const people = fixture.people.filter(shared);
  await page.route('**/api/**', (r) => r.fulfill({ status: 503, body: '{}' }));
  await page.route(MOCK_URL + '/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    const path = url.pathname;
    if (path.startsWith('/auth/v1/user')) return json(user);
    if (path.startsWith('/auth/v1/logout')) return json({}, 204);
    if (path === '/rest/v1/profiles') {
      if (req.method() === 'GET') return json({ display_name: 'Anahadh Birdh', batch: '25B', gfg_username: 'anahadh', leetcode_username: 'AnahadhBirdh', is_public: isPublic, avatar_url: myAvatar });
      const body = req.postDataJSON?.() ?? {};
      if ('avatar_url' in body) myAvatar = body.avatar_url;
      return json({ display_name: 'Anahadh Birdh', batch: '25B', gfg_username: 'anahadh', leetcode_username: 'AnahadhBirdh', is_public: isPublic, ...body }, 201);
    }
    if (path === '/rest/v1/playground_reports') {
      (page.__reports ??= []).push(req.postDataJSON?.() ?? null);
      return route.fulfill({ status: 201, headers: { 'access-control-allow-origin': '*' }, body: '' });
    }
    if (path === '/rest/v1/practice_backup' || path === '/rest/v1/lesson_backup') return json(req.method() === 'GET' ? [] : [], req.method() === 'GET' ? 200 : 201);
    if (path === '/rest/v1/rpc/my_batch_board') {
      if (!newRpc) return json({ code: 'PGRST202', message: 'Could not find the function' }, 404);
      if (!inBatch) return json({ batch: null, members: 0, sharing: false, people: [] });
      return json({ batch: fixture.batch, members: fixture.members, sharing, people: people.map((p, i) => ({ ...p, is_you: p.key === ME.key, avatar: avatarOf(p, i) })) });
    }
    if (path.startsWith('/rest/v1/rpc/my_batch_leaderboard')) {
      if (!inBatch) return json({ batch: null, sharing: false, entries: [] });
      const sorted = [...people].sort((a, b) => b.problems.length - a.problems.length);
      return json({ batch: fixture.batch, sharing, entries: sorted.map((p, i) => ({ name: p.name, solved: p.problems.length, is_you: p.key === ME.key, position: i + 1 })) });
    }
    if (path.startsWith('/rest/v1/rpc/')) return json(null);
    // storage: upload / remove your photo, sign links, and serve a tiny picture for each link
    if (path.startsWith('/storage/v1/object/sign/avatars/')) {
      const png = Buffer.from(PNGS[path.includes(ME.key) ? 0 : 1 + (path.charCodeAt(path.length - 8) % 3)], 'base64');
      return route.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: png });
    }
    if (path === '/storage/v1/object/sign/avatars') {
      const { paths = [] } = req.postDataJSON?.() ?? {};
      return json(paths.map((p) => ({ path: p, signedURL: `/object/sign/avatars/${p}?token=t`, error: null })));
    }
    if (path.startsWith('/storage/v1/object/avatars')) {
      if (req.method() === 'DELETE') { return json([{ name: `${ME.key}/avatar` }]); }
      return json({ Key: `avatars/${ME.key}/avatar`, Id: 'x' });
    }
    return json([]);
  });
}
