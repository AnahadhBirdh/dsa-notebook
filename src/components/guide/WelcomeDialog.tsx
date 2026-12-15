// The first-visit welcome on the home page: take the lesson tour, read the guide, or just start
// Class 0. Shown once per browser (src/guide/state.ts); the Guide stays in the top bar after that.
import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { markWelcomeSeen, welcomeSeen } from '../../guide/state';
import { stepPath } from '../../lib/steps';
import '../../styles/guide.css';

const TOUR = `${stepPath('class-04', 2)}?tour=1`;

export function WelcomeDialog() {
  const [show, setShow] = useState(() => !welcomeSeen());
  const [again, setAgain] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const navigate = useNavigate();
  const titleId = useId();

  useEffect(() => {
    if (show && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [show]);

  if (!show) return null;
  const choose = (to: string | null) => {
    markWelcomeSeen();
    dialog.current?.close();
    setShow(false);
    if (to) navigate(to);
  };
  return (
    <dialog
      ref={dialog}
      className="guide-welcome"
      aria-labelledby={titleId}
      // Esc ends here too. The dialog's close event comes a moment later (a queued task), so Close
      // saves at once as well: a reload right after Close must not bring the welcome back.
      onClose={() => { if (!again) markWelcomeSeen(); setShow(false); }}
    >
      <p className="guide-eyebrow">First time here?</p>
      <h2 id={titleId} className="guide-welcome__title">Welcome to DSA Notebook</h2>
      <p className="guide-lead">Your mentor's class notes, step by step, with an animation of what the code does. There is a lot you can do here, so pick how you want to start.</p>
      <div className="guide-welcome__options">
        <button type="button" className="guide-option is-primary" onClick={() => choose(TOUR)}>
          <b>Take the 1-minute tour</b>
          <span>A real lesson, each feature lit up: what it does and how to use it.</span>
        </button>
        <button type="button" className="guide-option" onClick={() => choose('/guide')}>
          <b>Read the guide</b>
          <span>Every feature: lessons, practice, playground, notes, leaderboard, shortcuts.</span>
        </button>
        <button type="button" className="guide-option" onClick={() => choose(stepPath('class-00', 1))}>
          <b>Just start Class 0</b>
          <span>Learn as you go. The guide is always in the top bar.</span>
        </button>
      </div>
      <div className="guide-welcome__foot">
        <label><input type="checkbox" checked={again} onChange={(e) => setAgain(e.target.checked)} /> Show this again next time</label>
        <button type="button" className="guide-card__skip" onClick={() => { if (!again) markWelcomeSeen(); dialog.current?.close(); }}>Close</button>
      </div>
    </dialog>
  );
}
