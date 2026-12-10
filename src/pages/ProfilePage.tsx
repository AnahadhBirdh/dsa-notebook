// #/profile: My profile (DESIGN-SPEC.md 3.1). You as a code object, your streak as a call stack,
// the 505 sheet problems as a memory map, chapters as a route map, recent solves as a git log, the
// usernames as imports, badges as stickers. Numbers come from this browser (synced with GFG and
// LeetCode); the cloud backup and the batch board come from Supabase.
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import type { Session } from '@supabase/supabase-js';
import { accountClient } from '../account/client';
import { joinBatch, setPublic, signOut, syncNow } from '../account/actions';
import { setAutoSync, useAutoSync } from '../account/autoSync';
import { rankBoard, type Ranked } from '../account/board';
import { useMine, type Mine } from '../account/mine';
import { displayNameOf, refreshBoard, useBoard, useCourse, useNow, useSession } from '../account/useAccount';
import { LoginCard } from '../components/account/LoginCard';
import { PhotoEditor } from '../components/account/PhotoEditor';
import { useMyAvatarPath } from '../account/avatar';
import { Avatar, CallStack, DifficultyRegisters, GitLog, MemoryMap, RouteMap, Sheet, Stickers } from '../components/account/parts';
import { loadRegistry } from '../lib/registry';
import { countBreakdown, timeAgo } from '../progress/stats';
import { activeAccount, switchAccount } from '../progress/store';
import { runSync } from '../progress/sync';
import '../styles/account.css';

interface Profile { display_name: string; gfg_username: string; leetcode_username: string; is_public: boolean }
interface ProfileRow { display_name: string; gfg_username: string | null; leetcode_username: string | null; is_public: boolean }
const COLUMNS = 'display_name,gfg_username,leetcode_username,is_public';
const USERNAME = /^[A-Za-z0-9_.-]{1,40}$/;

export default function ProfilePage() {
  const session = useSession();
  useEffect(() => {
    const url = new URL(window.location.href);
    if (session === undefined || url.searchParams.get('account') !== '1') return;
    url.searchParams.delete('account');
    window.history.replaceState(window.history.state, '', url);
  }, [session]);

  return (
    <div className="acct-bg">
      <div className="acct">
        {!accountClient ? <SetupPending /> : session === undefined ? <p className="acct-note" role="status">Checking your account…</p>
          : !session ? <SignedOut /> : <Signed key={session.user.id} session={session} />}
      </div>
    </div>
  );
}

function SetupPending() {
  return (
    <Sheet tab="login()">
      <h1 className="acct-h2">Accounts aren&apos;t switched on yet</h1>
      <p className="acct-note">Everything still works without an account: your progress is saved in this browser. <Link to="/practice/progress">Open My Progress →</Link></p>
    </Sheet>
  );
}

function SignedOut() {
  return (
    <>
      <p className="acct-kicker">auth.login()</p>
      <h1 className="acct-h1">My profile</h1>
      <div className="acct-states">
        <LoginCard />
        <Sheet tab="what you get">
          <h2 className="acct-h2">Your notebook, as data structures</h2>
          <ul className="acct-note">
            <li>Your streak as a <b>call stack</b>, the 505 sheet problems as a <b>memory map</b>.</li>
            <li>Chapters as a <b>route map</b>, recent solves as a <b>git log</b>.</li>
            <li>Your batch ranked as a <b>max-heap</b>, if you choose to share.</li>
          </ul>
          <p className="acct-note"><Link to="/practice/progress">Keep learning as a guest →</Link></p>
        </Sheet>
      </div>
    </>
  );
}

function Signed({ session }: { session: Session }) {
  const userId = session.user.id;
  const now = useNow();
  const course = useCourse();
  const mine = useMine(now);
  const boardState = useBoard();
  const [profile, setProfile] = useState<Profile | null>();
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const photo = useMyAvatarPath(userId);

  useEffect(() => {
    if (!accountClient) return;
    let live = true;
    accountClient.from('profiles').select(COLUMNS).eq('id', userId).maybeSingle<ProfileRow>().then(({ data, error }) => {
      if (!live) return;
      if (error) { setProfile(null); setStatus({ text: 'Could not load your profile. Refresh to retry.', bad: true }); return; }
      if (data) setProfile({ display_name: data.display_name, gfg_username: data.gfg_username ?? '', leetcode_username: data.leetcode_username ?? '', is_public: data.is_public });
      else {
        setProfile({ display_name: displayNameOf(session).slice(0, 80), gfg_username: mine?.progress.gfgUsername ?? '', leetcode_username: mine?.progress.leetcodeUsername ?? '', is_public: false });
        setEditing(true);
      }
    });
    return () => { live = false; };
    // mine is only read for the first-time defaults
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, session]);

  const board = boardState.status === 'ready' ? boardState.board : null;
  const sheet = course.sheet;
  const ranked = board && sheet ? rankBoard(board, sheet, course.lessonSteps, now) : [];
  const you = ranked.find((r) => r.person.isYou) ?? null;
  const name = profile?.display_name || displayNameOf(session);

  async function togglePublic() {
    if (!profile || busy) return;
    const next = !profile.is_public;
    setBusy(true);
    setStatus(null);
    try {
      await setPublic(userId, next, Boolean(board?.batch));
      setProfile({ ...profile, is_public: next });
      setStatus({ text: next ? (board?.batch ? 'Public: your batch can see your profile and your score is on the heap.' : 'Public. Join your batch with its invite code to appear on the heap.') : 'Hidden from classmates and the leaderboard.' });
    } catch {
      setStatus({ text: next ? 'Could not share yet. Solve or tick at least one sheet problem, then try again.' : 'Could not hide your profile. Try again.', bad: true });
      refreshBoard();
    } finally {
      setBusy(false);
    }
  }

  if (!mine || !sheet) return <p className="acct-status is-bad" role="alert">The problem sheet failed its check, so your profile can&apos;t be drawn.</p>;

  return (
    <>
      <div className="acct-row" style={{ marginTop: 0 }}>
        <div className="acct-main">
          <Sheet tab="profile.ts">
            <div className="acct-id">
              <div className="acct-id__left">
                <Avatar name={name} photo={photo} />
                <div className="acct-id__buttons">
                  <button type="button" className="acct-btn acct-btn--small" aria-expanded={editing} aria-controls="acct-edit" onClick={() => setEditing((e) => !e)} disabled={!profile}>
                    {editing ? 'close()' : 'edit()'}
                  </button>
                  <button type="button" className="acct-btn acct-btn--small" onClick={() => setPhotoOpen(true)} disabled={!profile} aria-haspopup="dialog">
                    {photo ? 'photo()' : '+ photo'}
                  </button>
                </div>
              </div>
              <StudentCode name={name} profile={profile} mine={mine} you={you} batch={board?.batch ?? null} members={board?.members ?? 0}
                total={sheet.totals.all} busy={busy} onToggle={() => void togglePublic()} />
            </div>
            {status && <p className={`acct-status${status.bad ? ' is-bad' : ' is-good'}`} role="status">{status.text}</p>}
          </Sheet>
        </div>
        <div className="acct-side">
          <Sheet tab="streak()  ·  call stack">
            <CallStack streak={mine.streak} best={mine.best} activity={mine.activity} now={now} />
          </Sheet>
        </div>
      </div>

      {photoOpen && (
        <PhotoEditor userId={userId} hasPhoto={Boolean(photo)} onClose={() => setPhotoOpen(false)} onSaved={(text) => { setPhotoOpen(false); setStatus({ text }); refreshBoard(); }} />
      )}
      {editing && profile && (
        <Editor userId={userId} profile={profile} onDone={(p, text) => { setProfile(p); setEditing(false); setStatus({ text }); }} onCancel={() => setEditing(false)} />
      )}
      {boardState.status === 'ready' && board && !board.batch && <JoinBatch publicOn={Boolean(profile?.is_public)} userId={userId} />}
      <MergeCard userId={userId} mine={mine} />

      <div className="acct-row">
        <Sheet tab={`problems[${sheet.totals.all}]  ·  memory map`} className="acct-main">
          <div className="acct-mem-head">
            <div>
              <h2 className="acct-h2">{mine.solved.size} of {sheet.totals.all} slots filled</h2>
              <p className="acct-note" style={{ marginTop: 6 }}>Every problem on the 25B sheet is one cell. Solve it and the cell lights up in its difficulty.</p>
            </div>
            <DifficultyRegisters counts={mine.counts} totals={sheet.totals} />
          </div>
          <MemoryMap sheet={sheet} solved={mine.solved} />
        </Sheet>
      </div>

      <div className="acct-row">
        <Sheet tab="chapters  ·  route map" className="acct-main">
          <RouteMap sheet={sheet} solved={mine.solved} finished={mine.ringed} here={mine.here} />
        </Sheet>
      </div>

      <div className="acct-row">
        <div className="acct-main">
          <Sheet tab="git log --solves">
            <GitLog entries={mine.log} activity={mine.activity} now={now} empty="No solves yet. Solve a problem from the sheet and it shows up here as a commit." />
            <p className="acct-note"><Link to="/practice/progress">Full history and heatmap →</Link></p>
          </Sheet>
        </div>
        <div className="acct-side">
          <Sources mine={mine} now={now} />
          <Sheet tab={`stickers  ·  ${mine.badges.filter((b) => b.earned).length} / ${mine.badges.length}`}>
            <Stickers badges={mine.badges} />
          </Sheet>
        </div>
      </div>

      <div className="acct-row">
        <Settings userId={userId} className="acct-main" />
      </div>
    </>
  );
}

function StudentCode({ name, profile, mine, you, batch, members, total, busy, onToggle }: {
  name: string; profile: Profile | null | undefined; mine: Mine; you: Ranked | null; batch: string | null; members: number; total: number; busy: boolean; onToggle: () => void;
}) {
  const pub = profile?.is_public ?? false;
  const move = you?.move ?? null;
  return (
    <div className="acct-code" aria-label="Your profile as a code object">
      <div className="is-flush"><span className="kw">const</span> student = {'{'}</div>
      <div><span className="k">name</span>: <span className="name">&quot;{name}&quot;</span>,</div>
      <div><span className="k">batch</span>: {batch ? <span className="s">&quot;{batch}&quot;</span> : <span className="c">null</span>},{!batch && <span className="c"> {'// join with your invite code'}</span>}</div>
      <div>
        <span className="k">rank</span>: {you ? <b className="acct-hl">{you.position}</b> : <span className="c">null</span>},{' '}
        <span className="c">{you ? `// of ${Math.max(members, 1)}${move ? ` · ${move > 0 ? '▲' : '▼'} ${Math.abs(move)} this week` : ''}` : pub && batch ? '// heapify after your first backup' : '// set public: true to join the heap'}</span>
      </div>
      <div><span className="k">points</span>: <b className="acct-hl">{mine.points}</b>, <span className="c">{'// easy×1 + medium×3 + hard×6'}</span></div>
      <div><span className="k">solved</span>: <span className="n">{mine.solved.size}</span>, <span className="c">{`// of ${total} sheet problems`}</span></div>
      <div>
        <span className="k">public</span>:{' '}
        <button type="button" role="switch" aria-checked={pub} className="acct-public" disabled={!profile || busy} onClick={onToggle}
          aria-label={`Public profile: ${pub ? 'on' : 'off'}`}>{busy ? '…' : String(pub)}</button>,{' '}
        <span className="c">{pub ? '// classmates can see this page' : '// hidden from classmates and the leaderboard'}</span>
      </div>
      <div className="is-flush">{'};'}</div>
    </div>
  );
}

function Editor({ userId, profile, onDone, onCancel }: { userId: string; profile: Profile; onDone: (p: Profile, text: string) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState(profile);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const bad = (v: string) => v.trim() !== '' && !USERNAME.test(v.trim());

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!accountClient || saving || bad(draft.gfg_username) || bad(draft.leetcode_username) || !draft.display_name.trim()) return;
    setSaving(true);
    setError('');
    const next = { ...draft, display_name: draft.display_name.trim(), gfg_username: draft.gfg_username.trim(), leetcode_username: draft.leetcode_username.trim() };
    try {
      const { error: failure } = await accountClient.from('profiles').upsert({
        id: userId, display_name: next.display_name, gfg_username: next.gfg_username || null, leetcode_username: next.leetcode_username || null, is_public: next.is_public,
      }, { onConflict: 'id' });
      if (failure) throw failure;
      switchAccount(next.gfg_username || undefined, next.leetcode_username || undefined);
      void runSync({ force: true });
      refreshBoard();
      onDone(next, 'Saved. Syncing GeeksforGeeks and LeetCode…');
    } catch {
      setError('Could not save. Your edits are still here; try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="acct-row" id="acct-edit">
      <Sheet tab="updateProfile()" className="acct-main acct-sheet--focus">
        <form onSubmit={(e) => void save(e)}>
          <div className="acct-form">
            <label>name<input required maxLength={80} value={draft.display_name} onChange={(e) => setDraft({ ...draft, display_name: e.target.value })} autoComplete="name" /></label>
            <label>gfg.username<input maxLength={40} value={draft.gfg_username} onChange={(e) => setDraft({ ...draft, gfg_username: e.target.value })} spellCheck={false} autoCapitalize="none" aria-invalid={bad(draft.gfg_username)} /></label>
            <label>leetcode.username<input maxLength={40} value={draft.leetcode_username} onChange={(e) => setDraft({ ...draft, leetcode_username: e.target.value })} spellCheck={false} autoCapitalize="none" aria-invalid={bad(draft.leetcode_username)} /></label>
          </div>
          {(bad(draft.gfg_username) || bad(draft.leetcode_username)) && <p className="acct-status is-bad">Usernames use only letters, numbers, dot, dash and underscore.</p>}
          <p className="acct-note">Your usernames are used to find your solved sheet problems. Email, usernames and My Notes are never shown to anyone.</p>
          <div className="acct-actions">
            <button type="submit" className="acct-btn acct-btn--primary" disabled={saving || !draft.display_name.trim()}>{saving ? 'Saving…' : 'save() && sync()'}</button>
            <button type="button" className="acct-btn" onClick={onCancel} disabled={saving}>cancel</button>
          </div>
          {error && <p className="acct-status is-bad" role="alert">{error}</p>}
        </form>
      </Sheet>
    </div>
  );
}

function JoinBatch({ publicOn, userId }: { publicOn: boolean; userId: string }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ text: string; bad?: boolean } | null>(null);
  const ok = /^[a-z0-9]{8,32}$/i.test(code.trim());
  return (
    <div className="acct-row">
      <Sheet tab="joinBatch(code)" className="acct-main">
        <h2 className="acct-h2">Join your batch</h2>
        <p className="acct-note">Enter the invite code your batch admin shared (8–32 letters or numbers). After you join, you choose whether to appear on the heap.</p>
        <form className="acct-join" onSubmit={(e) => {
          e.preventDefault();
          if (!ok || busy) return;
          setBusy(true);
          setStatus(null);
          joinBatch(code).then(async (batch) => {
            if (!batch) { setStatus({ text: 'That code didn’t work. Check it with your batch admin; after 5 tries, wait 15 minutes.', bad: true }); return; }
            setCode('');
            setStatus({ text: `Joined batch ${batch}.` });
            if (publicOn) await setPublic(userId, true, true).catch(() => undefined);
          }).catch(() => setStatus({ text: 'Could not join right now. Try again.', bad: true })).finally(() => setBusy(false));
        }}>
          <label>invite code<input value={code} onChange={(e) => setCode(e.target.value)} maxLength={32} spellCheck={false} autoComplete="off" autoCapitalize="none" /></label>
          <button type="submit" className="acct-btn acct-btn--primary" disabled={busy || !ok}>{busy ? 'Joining…' : 'join()'}</button>
        </form>
        {status && <p className={`acct-status${status.bad ? ' is-bad' : ' is-good'}`} role="status">{status.text}</p>}
      </Sheet>
    </div>
  );
}

const MERGE_DISMISSED = 'dsa-notebook:merge-dismissed:';

function MergeCard({ userId, mine }: { userId: string; mine: Mine }) {
  const auto = useAutoSync(userId, activeAccount());
  const [hidden, setHidden] = useState(() => {
    try { return sessionStorage.getItem(MERGE_DISMISSED + userId) === '1'; } catch { return false; }
  });
  if (auto || hidden || (mine.solved.size === 0 && mine.lessonsDone.length === 0)) return null;
  return (
    <div className="acct-row">
      <Sheet tab="merge(local, account)" className="acct-main">
        <h2 className="acct-h2">This browser has progress your account can keep</h2>
        <p className="acct-merge">
          <span className="add">+ {mine.solved.size} solved problems</span>
          <span className="add">+ {mine.lessonsDone.length} finished lessons</span>
          <span>nothing will be removed</span>
        </p>
        <p className="acct-note">Merge turns on auto-sync: this browser and your account keep each other up to date while the app is open.</p>
        <div className="acct-actions">
          <button type="button" className="acct-btn acct-btn--primary" onClick={() => setAutoSync(userId, activeAccount(), true)}>Merge</button>
          <button type="button" className="acct-btn" onClick={() => {
            setHidden(true);
            try { sessionStorage.setItem(MERGE_DISMISSED + userId, '1'); } catch { /* ignore */ }
          }}>Not now</button>
        </div>
      </Sheet>
    </div>
  );
}

function Sources({ mine, now }: { mine: Mine; now: Date }) {
  const registry = loadRegistry();
  const counts = registry.ok ? countBreakdown(mine.progress, registry.registry) : null;
  const [busy, setBusy] = useState(false);
  const synced = mine.progress.lastSuccessfulSyncAt ? timeAgo(new Date(mine.progress.lastSuccessfulSyncAt).toISOString(), now) : null;
  const line = (site: 'gfg' | 'leetcode', user: string | undefined) => (
    <p>
      <span className="kw">import</span> {site} <span className="kw">from</span> {user ? <span className="s">&quot;{user}&quot;</span> : <span className="c" style={{ display: 'inline', padding: 0 }}>null</span>};
      <span className="c">{user ? `// ${synced ? `✓ synced ${synced}` : 'not synced yet'} · ${counts ? counts[site].detected : 0} sheet problems` : '// add it with edit()'}</span>
    </p>
  );
  return (
    <Sheet tab="sources.ts">
      <div className="acct-sources">
        {line('gfg', mine.progress.gfgUsername)}
        {line('leetcode', mine.progress.leetcodeUsername)}
        {counts && counts.gfg.ticked + counts.leetcode.ticked + counts.other.ticked > 0 && <p><span className="c">{`// + ${counts.gfg.ticked + counts.leetcode.ticked + counts.other.ticked} ticked by hand`}</span></p>}
        <p><span className="c">{'// LeetCode only shares your last 20 accepted'}</span></p>
      </div>
      <div className="acct-sources__foot">
        <button type="button" className="acct-linkish" disabled={busy || (!mine.progress.gfgUsername && !mine.progress.leetcodeUsername)} onClick={() => {
          setBusy(true);
          void runSync({ force: true }).finally(() => setBusy(false));
        }}>{busy ? 'syncing…' : 'sync()'}</button>
        <Link to="/practice/progress" className="acct-mono">tick older solves →</Link>
      </div>
    </Sheet>
  );
}

function Settings({ userId, className }: { userId: string; className: string }) {
  const scope = activeAccount();
  const auto = useAutoSync(userId, scope);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ text: string; bad?: boolean } | null>(null);
  return (
    <Sheet tab="settings.json" className={className} id="settings">
      <div className="acct-settings">
        <div>
          <div>
            <h3>autoSync</h3>
            <p>Keep this browser and your account in sync while the app is open: solved problems and lesson steps. Nothing is ever removed.</p>
          </div>
          <button type="button" role="switch" aria-checked={auto} aria-label="Auto-sync on this device" className="acct-switch" onClick={() => setAutoSync(userId, scope, !auto)} />
        </div>
        <div>
          <div>
            <h3>backup()</h3>
            <p>Merge your cloud backup into this browser and back up anything new, right now.</p>
          </div>
          <button type="button" className="acct-btn acct-btn--small" disabled={busy} onClick={() => {
            setBusy(true);
            setStatus(null);
            syncNow(userId).then(() => { setStatus({ text: 'Backed up. This browser and your account match.' }); refreshBoard(); })
              .catch(() => setStatus({ text: 'Backup failed. Your progress is still on this device.', bad: true }))
              .finally(() => setBusy(false));
          }}>{busy ? 'working…' : 'backup now'}</button>
        </div>
        <div>
          <div>
            <h3>logout()</h3>
            <p>Your progress stays in this browser after you sign out.</p>
          </div>
          <button type="button" className="acct-btn acct-btn--small acct-btn--danger" onClick={() => void signOut().catch(() => setStatus({ text: 'Could not sign out. Try again.', bad: true }))}>logout()</button>
        </div>
      </div>
      {status && <p className={`acct-status${status.bad ? ' is-bad' : ' is-good'}`} role="status">{status.text}</p>}
    </Sheet>
  );
}
