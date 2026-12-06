import { useEffect, useId, useRef, useState } from 'react';
import { SPEEDS, type Frames } from './useFrames';

/**
 * The control bar at the bottom of the stage (docs/UI_V2_1.md section 6), shared by every animated
 * diagram and scene, left to right:
 *   Play / Pause   a green pill (icon + word): the only green control, never mistaken for a step
 *   ‹ Back | beat 5 / 12 | Next ›   the beat stepper (chevrons, never triangles)
 *   Restart        a text button with a circular arrow
 *   Step by step · Speed 0.5× / 1× / 2× · "?" (the keys)
 * Keys (the lesson page): Space play / pause, ← → beats, Shift + ← → steps, R restart.
 */
export function AnimationControls({ frames, compact = false }: { frames: Frames; compact?: boolean }) {
  const speedLabelId = useId();
  if (compact) return <CompactControls frames={frames} />;
  return (
    <div className="anim-controls" role="group" aria-label="Animation controls">
      <div className="anim-controls__buttons">
        <button type="button" className="anim-play" onClick={frames.togglePlay} disabled={frames.locked} aria-label={frames.playing ? 'Pause' : 'Play'}>
          <span className="anim-play__icon" aria-hidden="true">
            {frames.playing ? (
              <svg viewBox="0 0 24 24" width="14" height="14">
                <rect x="5" y="4" width="5" height="16" rx="1" />
                <rect x="14" y="4" width="5" height="16" rx="1" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="14" height="14">
                <path d="M7 4l13 8-13 8z" />
              </svg>
            )}
          </span>
          <span>{frames.playing ? 'Pause' : 'Play'}</span>
        </button>
        <span className="anim-divider" aria-hidden="true" />
        <div className="anim-stepper" role="group" aria-label="Step through beats">
          <button type="button" className="anim-stepper__btn" onClick={frames.prev} disabled={frames.isFirst || frames.locked} aria-label="Back one beat">
            <Chevron left /> <span>Back</span>
          </button>
          <span className="anim-counter" aria-label={`Beat ${frames.frame + 1} of ${frames.count}`}>
            beat {frames.frame + 1} / {frames.count}
          </span>
          <button type="button" className="anim-stepper__btn" onClick={frames.next} disabled={frames.isLast || frames.locked} aria-label="Next beat">
            <span>Next</span> <Chevron />
          </button>
        </div>
        <button type="button" className="anim-restart" onClick={frames.restart} disabled={frames.locked}>
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            <path d="M4 12a8 8 0 1 0 3-6.2" />
            <path d="M4 4v5h5" />
          </svg>
          <span>Restart</span>
        </button>
      </div>
      {frames.locked && <p className="anim-locked">🔒 Make your guess (or press "Show answer") to unlock Play</p>}

      <div className="anim-controls__right">
        <button
          type="button"
          className="anim-step-toggle"
          aria-pressed={frames.stepByStep}
          onClick={() => frames.setStepByStep(!frames.stepByStep)}
          title="Step by step: no autoplay, press Next for each beat"
        >
          <span className="switch" aria-hidden="true" />
          <span>Step by step</span>
        </button>
        <span id={speedLabelId} className="anim-speed__label">
          Speed
        </span>
        <div className="anim-speed" role="group" aria-labelledby={speedLabelId}>
          {SPEEDS.map((speed) => (
            <button key={speed} type="button" className="anim-speed__btn" aria-pressed={frames.speed === speed} onClick={() => frames.setSpeed(speed)}>
              {speed}×
            </button>
          ))}
        </div>
        <KeysHelp />
      </div>
    </div>
  );
}

function Chevron({ left = false }: { left?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <path d={left ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6'} />
    </svg>
  );
}

/** The "?" button: which keys do what. Closes with Escape or a click outside. */
function KeysHelp() {
  const [open, setOpen] = useState(false);
  const id = useId();
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      }
    };
    const onDown = (e: PointerEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [open]);
  return (
    <div className="keys-help" ref={wrap}>
      <button type="button" className="keys-help__btn" aria-expanded={open} aria-controls={id} aria-label="Keyboard keys" onClick={() => setOpen((o) => !o)}>
        ?
      </button>
      {open && (
        <div id={id} className="keys-help__pop" role="dialog" aria-label="Keyboard keys">
          <dl>
            <dt>
              <kbd>Space</kbd>
            </dt>
            <dd>play / pause</dd>
            <dt>
              <kbd>←</kbd> <kbd>→</kbd>
            </dt>
            <dd>previous / next beat</dd>
            <dt>
              <kbd>Shift</kbd> + <kbd>←</kbd> <kbd>→</kbd>
            </dt>
            <dd>previous / next step</dd>
            <dt>
              <kbd>R</kbd>
            </dt>
            <dd>restart</dd>
          </dl>
        </div>
      )}
    </div>
  );
}

/**
 * UI v2.5 (docs/UI_V2_5.md section 1): the bubble bar's one-row controls: the green Play / Pause
 * pill, ‹ beat n / m ›, and the speed button (1× → a menu with 0.5× / 1× / 2×, Step by step,
 * Restart and the keys).
 */
function CompactControls({ frames }: { frames: Frames }) {
  return (
    <div className="anim-controls is-compact" role="group" aria-label="Animation controls">
      <button type="button" className="anim-play" onClick={frames.togglePlay} disabled={frames.locked} aria-label={frames.playing ? 'Pause' : 'Play'}>
        <span className="anim-play__icon" aria-hidden="true">
          {frames.playing ? (
            <svg viewBox="0 0 24 24" width="13" height="13">
              <rect x="5" y="4" width="5" height="16" rx="1" />
              <rect x="14" y="4" width="5" height="16" rx="1" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="13" height="13">
              <path d="M7 4l13 8-13 8z" />
            </svg>
          )}
        </span>
        <span>{frames.playing ? 'Pause' : 'Play'}</span>
      </button>
      <div className="v25-beats" role="group" aria-label="Step through beats">
        <button type="button" onClick={frames.prev} disabled={frames.isFirst || frames.locked} aria-label="Back one beat">
          <Chevron left />
        </button>
        <span className="anim-counter" aria-label={`Beat ${frames.frame + 1} of ${frames.count}`}>
          {frames.frame + 1} / {frames.count}
        </span>
        <button type="button" onClick={frames.next} disabled={frames.isLast || frames.locked} aria-label="Next beat">
          <Chevron />
        </button>
      </div>
      <SpeedMenu frames={frames} />
      {frames.locked && <p className="anim-locked">🔒 Answer the question first (the ? Question chip) to unlock Play.</p>}
    </div>
  );
}

function SpeedMenu({ frames }: { frames: Frames }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        wrap.current?.querySelector<HTMLElement>('.v25-speed__btn')?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [open]);
  return (
    <div className="v25-speed" ref={wrap}>
      <button type="button" className="v25-speed__btn" aria-expanded={open} aria-controls={id} aria-label={`Speed ${frames.speed}× and more`} onClick={() => setOpen((o) => !o)}>
        {frames.speed}×
      </button>
      {open && (
        <div id={id} className="v25-speed__menu" role="group" aria-label="Speed and more">
          <p className="v25-speed__label">Speed</p>
          <div className="v25-speed__row">
            {SPEEDS.map((speed) => (
              <button key={speed} type="button" className="anim-speed__btn" aria-pressed={frames.speed === speed} onClick={() => frames.setSpeed(speed)}>
                {speed}×
              </button>
            ))}
          </div>
          <button type="button" className="anim-step-toggle" aria-pressed={frames.stepByStep} onClick={() => frames.setStepByStep(!frames.stepByStep)}>
            <span className="switch" aria-hidden="true" />
            <span>Step by step</span>
          </button>
          <button
            type="button"
            className="anim-restart"
            disabled={frames.locked}
            onClick={() => {
              frames.restart();
              setOpen(false);
            }}
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <path d="M4 12a8 8 0 1 0 3-6.2" />
              <path d="M4 4v5h5" />
            </svg>
            <span>Restart</span>
          </button>
          <p className="v25-speed__keys">
            <kbd>Space</kbd> play · <kbd>←</kbd> <kbd>→</kbd> beats · <kbd>Shift</kbd>+<kbd>←</kbd> <kbd>→</kbd> steps · <kbd>R</kbd> restart · <kbd>N</kbd> notebook
          </p>
        </div>
      )}
    </div>
  );
}
