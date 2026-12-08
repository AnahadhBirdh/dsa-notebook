import { useEffect, useRef, useState } from 'react';
import { NavLink, Link } from 'react-router';
import type { Session } from '@supabase/supabase-js';
import { accountClient } from '../../account/client';
import { initials } from '../../account/leaderboard';
import '../../styles/account-menu.css';

export default function AccountMenu() {
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    if (!accountClient) return;
    const { data: { subscription } } = accountClient.auth.onAuthStateChange((_event, next) => {
      setSession(next);
    });
    return () => subscription.unsubscribe();
  }, []);

  if (!session) return (
    <NavLink to="/profile" className={({ isActive }) => `nav-pill account-menu-guest${isActive ? ' is-active' : ''}`} aria-label="My profile">
      Profile
    </NavLink>
  );

  const metadataName = session.user.user_metadata.full_name ?? session.user.user_metadata.name;
  const name = typeof metadataName === 'string' && metadataName.trim() ? metadataName : 'My account';
  return <SignedInMenu key={session.user.id} name={name} />;
}

function SignedInMenu({ name }: { name: string }) {
  const details = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    function dismiss(event: PointerEvent) {
      if (details.current?.open && event.target instanceof Node && !details.current.contains(event.target)) {
        details.current.open = false;
      }
    }
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, []);

  function close() {
    if (details.current) details.current.open = false;
  }

  async function signOut() {
    if (!accountClient || pending) return;
    setPending(true);
    setError('');
    try {
      const { error: failure } = await accountClient.auth.signOut({ scope: 'local' });
      if (failure) throw failure;
    } catch {
      setError('Could not sign out. Try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <details className="account-menu" ref={details} onKeyDown={(event) => {
      if (event.key !== 'Escape' || !details.current?.open) return;
      event.stopPropagation();
      close();
      summary.current?.focus();
    }}>
      <summary ref={summary} aria-label="Account menu">{initials(name)}</summary>
      <div className="account-menu__panel">
        <strong>{name}</strong>
        <nav aria-label="Account">
          <Link to="/profile" onClick={close}>Profile</Link>
          <Link to="/leaderboard" onClick={close}>Batch leaderboard</Link>
          <Link to="/practice/progress" onClick={close}>My practice progress</Link>
          <button type="button" disabled={pending} onClick={() => void signOut()}>{pending ? 'Signing out…' : 'Sign out'}</button>
        </nav>
        {error && <p role="status">{error}</p>}
      </div>
    </details>
  );
}
