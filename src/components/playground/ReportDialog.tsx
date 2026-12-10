// "Looks wrong?" in the Playground: the student says what looks wrong (the picture, the complexity,
// the output) and, only if they agree, sends the code so it can be checked and added to the test
// programs (tests/playground-corpus.json). Signed in: saved to the playground_reports table
// (supabase/migrations/202612110010_playground_reports.sql; students can add, never read). Signed
// out: the report is copied, to paste to the mentor. Loaded only when opened.
import { useEffect, useId, useRef, useState } from 'react';
import { accountClient } from '../../account/client';
import { REPORT_KINDS as KINDS, reportText, type ReportInput, type ReportKind } from '../../playground/report';

type Status = { kind: 'idle' } | { kind: 'sending' } | { kind: 'sent' } | { kind: 'copied' } | { kind: 'error'; text: string };

export default function ReportDialog({ input, onClose }: { input: ReportInput; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [kind, setKind] = useState<ReportKind>('picture');
  const [note, setNote] = useState('');
  const [consent, setConsent] = useState(false);
  const [signedIn, setSignedIn] = useState<boolean | null>(accountClient ? null : false);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
    let alive = true;
    accountClient?.auth.getSession().then(({ data }) => alive && setSignedIn(Boolean(data.session)), () => alive && setSignedIn(false));
    return () => {
      alive = false;
    };
  }, []);

  const tooLong = input.code.length > 20000;
  const send = async () => {
    if (!accountClient) return;
    setStatus({ kind: 'sending' });
    const { error } = await accountClient.from('playground_reports').insert({
      kind,
      note: note.trim().slice(0, 500),
      lang: input.lang,
      entry: input.entry,
      code: input.code,
      args: input.args,
      stdin: input.stdin.slice(0, 2000),
    });
    if (!error) setStatus({ kind: 'sent' });
    else setStatus({ kind: 'error', text: /too many reports/i.test(error.message) ? 'You have sent 20 reports today: please try again tomorrow.' : `It couldn't be sent (${error.message}). You can copy it instead.` });
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(reportText(input, kind, note));
      setStatus({ kind: 'copied' });
    } catch {
      setStatus({ kind: 'error', text: "Copying isn't allowed in this browser: select the code and copy it by hand." });
    }
  };

  const done = status.kind === 'sent' || status.kind === 'copied';
  return (
    <dialog ref={dialog} className="pg-report" aria-labelledby={titleId} onClose={onClose}>
      <h2 id={titleId} className="pg-report__title">Does something look wrong?</h2>
      {done ? (
        <>
          <p className="pg-report__text" role="status">
            {status.kind === 'sent'
              ? 'Thank you! Your report and code were sent. They will be checked, fixed, and added to the test programs so it stays fixed.'
              : 'Copied. Paste it to your mentor (for example in your class group), so it can be checked and fixed.'}
          </p>
          <div className="pg-report__actions">
            <button type="button" className="pg-report__btn is-primary" onClick={() => dialog.current?.close()}>
              Close
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="pg-report__text">Tell us what looks wrong. Your code is sent with it, so the mistake can be found and fixed for everyone.</p>
          <fieldset className="pg-report__kinds">
            <legend className="sr-only">What looks wrong</legend>
            {KINDS.map(([k, label]) => (
              <label key={k} className="pg-report__kind">
                <input type="radio" name="report-kind" value={k} checked={kind === k} onChange={() => setKind(k)} /> {label}
              </label>
            ))}
          </fieldset>
          <label className="pg-report__label">
            What did you expect? <span className="pg-report__muted">(optional)</span>
            <textarea className="pg-report__note" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. the rows of two calls are drawn as one loop" />
          </label>
          <label className="pg-report__consent">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> Send my code ({input.code.split('\n').length} lines) with this report
          </label>
          {tooLong && <p className="pg-report__warn">This code is longer than 20,000 characters: copy the report instead.</p>}
          {status.kind === 'error' && (
            <p className="pg-report__warn" role="alert">
              {status.text}
            </p>
          )}
          <div className="pg-report__actions">
            <button type="button" className="pg-report__link" onClick={() => dialog.current?.close()}>
              Cancel
            </button>
            <span className="pg-report__gap" />
            <button type="button" className="pg-report__btn" onClick={() => void copy()} disabled={!consent}>
              Copy report
            </button>
            {signedIn && (
              <button type="button" className="pg-report__btn is-primary" onClick={() => void send()} disabled={!consent || tooLong || status.kind === 'sending'}>
                {status.kind === 'sending' ? 'Sending…' : 'Send report'}
              </button>
            )}
          </div>
          {signedIn === false && <p className="pg-report__muted">Sign in (Profile) to send it directly; until then, copy it and paste it to your mentor.</p>}
        </>
      )}
    </dialog>
  );
}
