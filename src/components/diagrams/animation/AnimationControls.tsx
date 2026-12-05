import { useId } from 'react';
import { SPEEDS, type Frames } from './useFrames';

/**
 * The control bar at the bottom of the stage (docs/UI_V2.md section 3), shared by every animated
 * diagram and scene: ⏮ Restart · ◀ Previous beat · ▶ Play / ⏸ Pause · "Next beat" (purple) ·
 * "Beat 3 of 9" · Step by step · Speed 0.5× / 1× / 2×
 */
export function AnimationControls({ frames }: { frames: Frames }) {
  const speedLabelId = useId();

  return (
    <div className="anim-controls" role="group" aria-label="Animation controls">
      <div className="anim-controls__buttons">
        <button type="button" className="anim-btn" onClick={frames.restart} disabled={frames.locked} aria-label="Restart" title="Restart">
          <Icon d="M5 5h2.5v14H5zM19 5l-10 7 10 7z" />
        </button>
        <button type="button" className="anim-btn" onClick={frames.prev} disabled={frames.isFirst || frames.locked} aria-label="Previous beat" title="Previous beat">
          <Icon d="M15 5l-8 7 8 7z" />
        </button>
        <button
          type="button"
          className="anim-btn anim-btn--play"
          onClick={frames.togglePlay}
          disabled={frames.locked}
          aria-label={frames.playing ? 'Pause' : 'Play'}
          title={frames.playing ? 'Pause' : 'Play'}
        >
          {frames.playing ? <Icon d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /> : <Icon d="M8 5l11 7-11 7z" />}
        </button>
        <button type="button" className="anim-btn anim-btn--next" onClick={frames.next} disabled={frames.isLast || frames.locked} title="Next beat (one step of the animation)">
          Next beat
        </button>
        <span className="anim-counter" aria-label={`Beat ${frames.frame + 1} of ${frames.count}`}>
          Beat {frames.frame + 1} of {frames.count}
        </span>
      </div>
      {frames.locked && <p className="anim-locked">🔒 Make your guess (or press "Show answer") to unlock ▶</p>}

      <div className="anim-controls__right">
      <button
        type="button"
        className="anim-step-toggle"
        aria-pressed={frames.stepByStep}
        onClick={() => frames.setStepByStep(!frames.stepByStep)}
        title="Step by step: no autoplay, press ▶| for each frame"
      >
        <span className="switch" aria-hidden="true" />
        Step by step
      </button>
      <span id={speedLabelId} className="anim-speed__label">
        Speed
      </span>
      <div className="anim-speed" role="group" aria-labelledby={speedLabelId}>
        {SPEEDS.map((speed) => (
          <button
            key={speed}
            type="button"
            className="anim-speed__btn"
            aria-pressed={frames.speed === speed}
            onClick={() => frames.setSpeed(speed)}
          >
            {speed}×
          </button>
        ))}
      </div>
      </div>
    </div>
  );
}

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d={d} fill="currentColor" />
    </svg>
  );
}
