// The account menu in the header (DESIGN-SPEC.md 3.4, "menu.open"): your initials; open it for
// rank · points · stack depth, and links to your profile, the heap and settings. Signed out: "Profile".
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink } from 'react-router';
import type { Session } from '@supabase/supabase-js';
import { signOut } from '../../account/actions';
import { initials, rankBoard } from '../../account/board';
import { useMine } from '../../account/mine';
import { displayNameOf, useBoard, useCourse, useNow, useSession } from '../../account/useAccount';
import { Avatar } from '../account/parts';
import { useAvatarUrl, useMyAvatarPath } from '../../account/avatar';
import '../../styles/account.css';

export default function AccountMenu() {
  const session = useSession();
  if (!session) return (
    <NavLink to="/profile" className={({ isActive }) => `nav-pill${isActive ? ' is-active' : ''}`}>Profile</NavLink>
  );
  return <SignedInMenu key={session.user.id} session={session} />;
}

function SignedInMenu({ session }: { session: Session }) {
  const details = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);
  const [error, setError] = useState('');
  const name = displayNameOf(session);
  const photo = useMyAvatarPath(session.user.id);
  const photoUrl = useAvatarUrl(photo);
  const now = useNow();
  const mine = useMine(now);
  const state = useBoard();
  const course = useCourse();
  const you = state.status === 'ready' && course.sheet ? rankBoard(state.board, course.sheet, course.lessonSteps, now).find((r) => r.person.isYou) : undefined;

  useEffect(() => {
    const dismiss = (event: PointerEvent) => {
      if (details.current?.open && event.target instanceof Node && !details.current.contains(event.target)) details.current.open = false;
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, []);
  const close = () => { if (details.current) details.current.open = false; };

  const facts = [you ? `rank ${you.position}` : null, mine ? `${mine.points} pts` : null, mine ? `${mine.streak}d stack` : null].filter(Boolean).join(' · ');
  return (
    <details className="acct-menu" ref={details} onKeyDown={(event) => {
      if (event.key !== 'Escape' || !details.current?.open) return;
      event.stopPropagation();
      close();
      summary.current?.focus();
    }}>
      <summary ref={summary} aria-label={`Account menu for ${name}`} className={photoUrl ? 'has-photo' : undefined}>{photoUrl ? <img src={photoUrl} alt="" /> : initials(name)}</summary>
      <div className="acct-menu__panel">
        <span className="acct-tab" aria-hidden="true">menu.open</span>
        <div className="acct-menu__who">
          <Avatar name={name} photo={photo} size="sm" />
          <div><b>{name}</b><span className="acct-mono">{facts}</span></div>
        </div>
        <ul className="acct-menu__links">
          <li><Link to="/profile" onClick={close}>→ profile</Link></li>
          <li><Link to="/leaderboard" onClick={close}>→ heap</Link></li>
          <li><Link to="/practice/progress" onClick={close}>→ my progress</Link></li>
          <li><Link to="/profile#settings" onClick={() => { close(); setTimeout(() => document.getElementById('settings')?.scrollIntoView({ block: 'start' }), 300); }}>→ settings</Link></li>
          <li><button type="button" className="is-logout" onClick={() => { close(); signOut().catch(() => setError('Could not sign out. Try again.')); }}>logout()</button></li>
        </ul>
        {error && <p className="acct-status is-bad" role="status">{error}</p>}
      </div>
    </details>
  );
}
