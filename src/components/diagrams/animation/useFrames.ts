// The shared animation engine (docs/LESSON_FORMAT.md, "Animation").
//
// An animated diagram turns its props into a list of frames (0 … frameCount-1) and draws
// whichever frame `useFrames` says is current. This hook only owns WHICH frame is shown and
// WHETHER it is playing; the diagram decides what each frame looks like.
//
//   const frames = useFrames(lines.length, diagram.animation);
//   ... draw lines[0 … frames.frame] ...
//   <AnimationControls frames={frames} />
//
// Rules implemented here:
//   - autoplay (default true): play once from frame 1 and stop on the last frame.
//     Otherwise show frame 1 and wait for Play.
//   - prefers-reduced-motion: never autoplay; start on the LAST frame (the complete picture).
//   - Play while on the last frame starts again from frame 1.
//   - Prev / Next / Restart are manual: Prev and Next pause; Restart plays from frame 1.
//   - speed 0.5× / 1× / 2× divides the time per frame (intervalMs, default 900).
//   - Optional `durations`: a different wait after each frame (ms at 1×), for diagrams whose
//     frames are not evenly spaced (graph-fire: reading time + the minutes until the next event).
//   - Narration needs reading time: the wait per frame is at least MIN_INTERVAL_MS (1800).
//   - "Step by step" (on by default for steps that have code): no autoplay; the reader presses
//     ▶| for each frame. Turning it on pauses playback.
//   - UI v3: inside the lesson page (StartPausedContext) nothing autoplays: every step opens
//     paused on frame 1 and waits for Play. Restart and Play still play.
//   - `resetKey`: when it changes, start over (number-line keeps its component from one proof
//     step to the next so the items do not jump, but each step's script starts from frame 1).
//   - Leaving the step unmounts the diagram, which clears the timer (stops it). Coming back
//     mounts it again, so it starts fresh (restarts it).

import type { Transition } from 'motion/react';
import { useCallback, useContext, useEffect, useState } from 'react';
import { StartPausedContext } from '../../../lib/v25';
import type { AnimationSettings } from '../../../types/lesson';
import { usePredictGate } from '../../../user/predict';
import { useDiagramContext } from '../diagramContext';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

export type Speed = 0.5 | 1 | 2;
export const SPEEDS: readonly Speed[] = [0.5, 1, 2];
/** Narrated frames need time to be read: never faster than this at 1×. */
export const MIN_INTERVAL_MS = 1800;
export const DEFAULT_INTERVAL_MS = MIN_INTERVAL_MS;

export interface FramesOptions {
  /** Wait after each frame (ms at 1×) instead of the fixed interval. */
  durations?: readonly number[];
  /** When this changes, the animation starts over. */
  resetKey?: string;
  /** Start in step-by-step mode (default: on for steps with code). The playground's trace uses it. */
  initialStepByStep?: boolean;
  /** Start on the first frame even with reduced motion (a scene: its checkpoints must not be skipped). */
  startFirst?: boolean;
}

export interface Frames {
  /** Current frame, 0-based. */
  frame: number;
  count: number;
  isFirst: boolean;
  isLast: boolean;
  playing: boolean;
  speed: Speed;
  /** Step by step: no autoplay, one frame per ▶| press. */
  stepByStep: boolean;
  setStepByStep: (on: boolean) => void;
  /** "Guess first": Play is locked until the step's question is answered. */
  locked: boolean;
  /** The animation started playing by itself when the step opened. */
  autoplays: boolean;
  /** The reader asked for reduced motion: diagrams should make transitions instant. */
  reducedMotion: boolean;
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  next: () => void;
  prev: () => void;
  restart: () => void;
  /** Jump to a frame (0-based) and pause: "Explain my code" chapters and code-map cards. */
  goTo: (frame: number) => void;
  setSpeed: (speed: Speed) => void;
}

interface PlayState {
  frame: number;
  playing: boolean;
  key: string | undefined;
}

export function useFrames(frameCount: number, animation?: AnimationSettings, options: FramesOptions = {}): Frames {
  const { durations, resetKey, initialStepByStep, startFirst } = options;
  const count = Math.max(1, Math.floor(frameCount));
  const last = count - 1;
  const reducedMotion = usePrefersReducedMotion();
  const context = useDiagramContext();
  const { locked } = usePredictGate();
  const startPaused = useContext(StartPausedContext);
  const [stepByStep, setStepByStepState] = useState(() => initialStepByStep ?? context?.step.code !== undefined);
  const autoplays = !startPaused && (animation?.autoplay ?? true) && !stepByStep && !reducedMotion && count > 1 && !locked;
  const intervalMs = Math.max(animation?.intervalMs ?? DEFAULT_INTERVAL_MS, MIN_INTERVAL_MS);

  // Decided when the diagram appears (i.e. when the step opens), and again on a new resetKey.
  // (while a "guess first" question is open, never jump to the last frame: it would give the answer away)
  const start = (): PlayState =>
    reducedMotion && !locked && !startFirst ? { frame: last, playing: false, key: resetKey } : { frame: 0, playing: autoplays, key: resetKey };
  const [state, setState] = useState<PlayState>(start);
  if (state.key !== resetKey) setState(start()); // a new step for a kept component: start over
  const [speed, setSpeed] = useState<Speed>(1);

  // If the number of frames shrinks (props changed), never point past the end.
  const frame = Math.min(state.frame, last);
  const playing = state.playing && frame < last;

  // The clock: while playing, wait one interval, then show the next frame.
  // Stops by itself on the last frame. Cleared on pause, on any change, and on unmount.
  const wait = (durations?.[frame] ?? intervalMs) / speed;
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      setState((s) => {
        const nextFrame = Math.min(s.frame + 1, last);
        return { ...s, frame: nextFrame, playing: nextFrame < last };
      });
    }, wait);
    return () => window.clearTimeout(timer);
  }, [playing, frame, wait, last]);

  const play = useCallback(
    () => setState((s) => (s.frame >= last ? { ...s, frame: 0, playing: count > 1 } : { ...s, playing: true })),
    [last, count],
  );
  const pause = useCallback(() => setState((s) => ({ ...s, playing: false })), []);
  const togglePlay = useCallback(() => (playing ? pause() : play()), [playing, pause, play]);
  const next = useCallback(() => setState((s) => ({ ...s, frame: Math.min(s.frame + 1, last), playing: false })), [last]);
  const prev = useCallback(() => setState((s) => ({ ...s, frame: Math.max(s.frame - 1, 0), playing: false })), []);
  // Restart: back to frame 1; plays on its own unless the reader goes step by step.
  const restart = useCallback(
    () => setState((s) => ({ ...s, frame: 0, playing: count > 1 && !stepByStep })),
    [count, stepByStep],
  );
  const goTo = useCallback((target: number) => setState((s) => ({ ...s, frame: Math.max(0, Math.min(Math.floor(target), last)), playing: false })), [last]);
  const setStepByStep = useCallback((on: boolean) => {
    setStepByStepState(on);
    if (on) setState((s) => ({ ...s, playing: false }));
  }, []);

  return {
    frame,
    count,
    isFirst: frame === 0,
    isLast: frame === last,
    playing,
    speed,
    stepByStep,
    setStepByStep,
    locked,
    autoplays,
    reducedMotion,
    play,
    pause,
    togglePlay,
    next,
    prev,
    restart,
    goTo,
    setSpeed,
  };
}

/** A motion transition, or an instant one when the reader asked for reduced motion. */
export function transitionFor(frames: Pick<Frames, 'reducedMotion'>, transition: Transition): Transition {
  return frames.reducedMotion ? { duration: 0 } : transition;
}
