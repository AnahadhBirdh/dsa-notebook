// The login() card (DESIGN-SPEC.md 3.4): Continue with Google, used on Profile, Leaderboard and Classmate.
import { useState, type ReactNode } from 'react';
import { signInWithGoogle } from '../../account/actions';
import { Sheet } from './parts';

export function LoginCard({ title = <>Save your progress <span className="acct-hl">everywhere</span></>, note = '', tab = 'login()' }: { title?: ReactNode; note?: string; tab?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <Sheet tab={tab}>
      <h1 className="acct-h2">{title}</h1>
      <p className="acct-note">{note} Sign in to keep your streak across devices and join your batch&apos;s heap. Everything still works without an account.</p>
      <div className="acct-actions">
        <button type="button" className="acct-btn acct-btn--google" disabled={busy} onClick={() => {
          setBusy(true);
          setError('');
          signInWithGoogle().catch(() => { setError('Google sign-in could not start. Try again.'); setBusy(false); });
        }}>{busy ? 'Opening Google…' : 'Continue with Google'}</button>
      </div>
      <p className="acct-note acct-mono">{'// we never see your password'}</p>
      {error && <p className="acct-status is-bad" role="alert">{error}</p>}
    </Sheet>
  );
}

