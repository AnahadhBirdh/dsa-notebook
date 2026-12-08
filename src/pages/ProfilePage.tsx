import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import type { Session } from '@supabase/supabase-js';
import { accountClient, accountRedirectUrl } from '../account/client';
import { LessonBackup } from '../components/progress/LessonBackup';
import { ProfileProgress, ProfileStreak } from '../components/progress/ProfileProgress';
import { setAutoSync, useAutoSync } from '../account/autoSync';
import { activeAccount, useProgress } from '../progress/store';
import '../styles/profile.css';
import '../styles/profile-progress.css';

interface ProfileFields {
  display_name: string;
  batch: string;
  gfg_username: string;
  leetcode_username: string;
  is_public: boolean;
}

interface ProfileRow {
  display_name: string;
  batch: string | null;
  gfg_username: string | null;
  leetcode_username: string | null;
  is_public: boolean;
}

const columns = 'display_name,batch,gfg_username,leetcode_username,is_public';
const toFields = (row: ProfileRow): ProfileFields => ({
  ...row,
  batch: row.batch ?? '',
  gfg_username: row.gfg_username ?? '',
  leetcode_username: row.leetcode_username ?? '',
});

export default function ProfilePage() {
  const [session, setSession] = useState<Session | null>();
  const [status, setStatus] = useState('');
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!accountClient) return;
    const { data: { subscription } } = accountClient.auth.onAuthStateChange((_event, next) => {
      setSession(next);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session === undefined) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('account') !== '1') return;
    url.searchParams.delete('account');
    window.history.replaceState(window.history.state, '', url);
  }, [session]);

  async function signIn() {
    if (!accountClient) return;
    setPending(true);
    setStatus('');
    try {
      const { error } = await accountClient.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: accountRedirectUrl(window.location) },
      });
      if (error) throw error;
    } catch {
      setStatus('Google sign-in could not start. Try again.');
      setPending(false);
    }
  }

  async function signOut() {
    if (!accountClient) return;
    setPending(true);
    setStatus('');
    try {
      const { error } = await accountClient.auth.signOut({ scope: 'local' });
      if (error) throw error;
    } catch {
      setStatus('Could not sign out. Try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <div className={session ? "account-page profile-page" : "account-page"}>
      <section className="account-sheet">
        <span className="account-sheet__tab">profile.ts</span>
        {!accountClient ? (
          <>
            <h1>My profile</h1>
            <p>Account setup is pending.</p>
            <Link to="/account-preview">Open the account designs</Link>
          </>
        ) : session === undefined ? (
          <p role="status">Checking your account…</p>
        ) : !session ? (
          <>
            <h1>Sign in to DSA Notebook</h1>
            <p>Use your Google account to save your profile and settings.</p>
            <div className="account-actions">
              <button type="button" onClick={() => void signIn()} disabled={pending}>Continue with Google</button>
              <Link to="/">Keep learning as a guest</Link>
            </div>
          </>
        ) : (
          <div className="account-actions account-actions--header">
            <h1>My profile</h1>
            <button type="button" onClick={() => void signOut()} disabled={pending}>Sign out</button>
          </div>
        )}
        {status && <p role="status">{status}</p>}
      </section>
      {session && (
        <>
          <div className="profile-spread">
            <ProfileEditor key={session.user.id} session={session} />
            <ProfileStreak />
          </div>
          <AutoSyncSetting userId={session.user.id} />
          <LessonBackup key={session.user.id} userId={session.user.id} />
          <ProfileProgress />
        </>
      )}
    </div>
  );
}

function AutoSyncSetting({ userId }: { userId: string }) {
  const progress = useProgress();
  const scope = activeAccount();
  const enabled = useAutoSync(userId, scope);
  const practiceNames = [progress.gfgUsername, progress.leetcodeUsername].filter(Boolean).join(' · ');
  return (
    <section className="account-sheet">
      <h2 className="account-sheet__tab">progress · auto-sync</h2>
      <label className="account-actions">
        <input type="checkbox" checked={enabled} onChange={(event) => setAutoSync(userId, scope, event.target.checked)} />
        Auto-sync progress on this device
      </label>
      <p>Merge saved lesson steps and solved problems, then back up new progress while the app is open.</p>
      <p>Practice account: {practiceNames || 'No linked practice usernames'}. Use the same usernames and turn on sync on another device to restore there.</p>
    </section>
  );
}

function ProfileEditor({ session }: { session: Session }) {
  const id = session.user.id;
  const accountName = session.user.user_metadata.full_name ?? session.user.user_metadata.name;
  const [draft, setDraft] = useState<ProfileFields>();
  const [saved, setSaved] = useState<ProfileFields>();
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!accountClient) return;
    const client = accountClient;
    let active = true;
    async function load() {
      try {
        const { data, error } = await client.from('profiles').select(columns).eq('id', id).maybeSingle<ProfileRow>();
        if (error) throw error;
        if (!active) return;
        const fields = data ? toFields(data) : {
          display_name: typeof accountName === 'string' ? accountName.trim().slice(0, 80) : '',
          batch: '', gfg_username: '', leetcode_username: '', is_public: false,
        };
        setDraft(fields);
        if (data) setSaved(fields);
        else setEditing(true);
      } catch {
        if (active) setStatus('Could not load your profile. Refresh to retry.');
      }
    }
    void load();
    return () => { active = false; };
  }, [id, accountName]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accountClient || !draft || saving) return;
    setSaving(true);
    setStatus('');
    try {
      const { data, error } = await accountClient.from('profiles').upsert({
        id,
        display_name: draft.display_name.trim(),
        batch: draft.batch.trim() || null,
        gfg_username: draft.gfg_username.trim() || null,
        leetcode_username: draft.leetcode_username.trim() || null,
        is_public: draft.is_public,
      }, { onConflict: 'id' }).select(columns).single<ProfileRow>();
      if (error) throw error;
      const fields = toFields(data);
      setDraft(fields);
      setSaved(fields);
      setEditing(false);
      setStatus('Profile saved.');
    } catch {
      setStatus('Could not save your changes. Your edits are still here. Try again.');
    } finally {
      setSaving(false);
    }
  }

  const update = <K extends keyof ProfileFields>(key: K, value: ProfileFields[K]) => {
    setDraft((fields) => fields ? { ...fields, [key]: value } : fields);
  };

  return (
    <section className="account-sheet">
      <span className="account-sheet__tab">{editing ? 'updateProfile()' : 'const student'}</span>
      {!draft ? <p role="status">{status || 'Loading your profile…'}</p> : editing ? (
        <form onSubmit={(event) => void save(event)}>
          <fieldset disabled={saving}>
            <label>name<input required maxLength={80} value={draft.display_name} onChange={(e) => update('display_name', e.target.value)} /></label>
            <label>batch<input maxLength={20} value={draft.batch} onChange={(e) => update('batch', e.target.value)} /></label>
            <label>gfg.username<input maxLength={40} pattern="[A-Za-z0-9_.\\-]{1,40}" value={draft.gfg_username} onChange={(e) => update('gfg_username', e.target.value)} /></label>
            <label>leetcode.username<input maxLength={40} pattern="[A-Za-z0-9_.\\-]{1,40}" value={draft.leetcode_username} onChange={(e) => update('leetcode_username', e.target.value)} /></label>
            <label className="account-actions"><input type="checkbox" checked={draft.is_public} onChange={(e) => update('is_public', e.target.checked)} />Allow me to share my score with my batch</label>
            <div className="account-actions">
              <button type="submit" disabled={!draft.display_name.trim()}>{saving ? 'Saving…' : 'save()'}</button>
              {saved && <button type="button" onClick={() => { setDraft(saved); setEditing(false); setStatus(''); }}>Cancel</button>}
            </div>
          </fieldset>
        </form>
      ) : (
        <>
          <div className="profile-identity">
            <div className="profile-avatar-actions">
              <span className="profile-avatar" aria-hidden="true">
                {draft.display_name.trim().split(/\s+/).slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join('') || '–'}
              </span>
              <div className="account-actions">
                <button type="button" onClick={() => { setEditing(true); setStatus(''); }}>edit()</button>
              </div>
            </div>
            <div>
              <p className="profile-code-label">const student = {'{'}</p>
              <dl className="account-code">
                <div><dt>name</dt><dd className="profile-name">{draft.display_name}</dd></div>
                <div><dt>batch</dt><dd>{draft.batch || 'Unassigned'}</dd></div>
                <div><dt>public</dt><dd>{String(draft.is_public)}</dd></div>
              </dl>
              <p className="profile-code-label">{'};'}</p>
              <dl className="account-code profile-sources">
                <div><dt>import gfg from</dt><dd>{draft.gfg_username ? JSON.stringify(draft.gfg_username) : 'Not linked'}</dd></div>
                <div><dt>import leetcode from</dt><dd>{draft.leetcode_username ? JSON.stringify(draft.leetcode_username) : 'Not linked'}</dd></div>
              </dl>
            </div>
          </div>
        </>
      )}
      {draft && status && <p role="status">{status}</p>}
    </section>
  );
}
