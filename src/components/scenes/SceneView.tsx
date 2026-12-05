// A Learn-mode scene (docs/LEARN_MODE.md "Scenes", "Checkpoints"): its state machine gives one state
// per beat; this view plays the beats on the shared animation clock (speed, pause, Step by step,
// reduced motion = each beat's end state) and draws the state with the scene kind's component. The
// narration is the dialog bubble, pointing at the beat's anchor (`at`), with the beat's `who`.
//
// Checkpoints: a beat with a checkpoint stops playback and the bubble becomes the question. Right →
// "Right! {why}" and it plays on; wrong → "Not quite. {why}" with "Watch that part again" (back to
// replayFrom, playing to the checkpoint) and "Continue". Answers are remembered per step. Revise mode
// shows the answer in the bubble directly. The code panel, step list and theory link stay usable.

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { readStorage, writeStorage } from '../../lib/storage';
import { useLearnMode } from '../../lib/learnMode';
import { runScene } from '../../scenes/engine';
import type { Beat, Checkpoint, Scene, SceneState } from '../../scenes/types';
import { AnimatedDiagram } from '../diagrams/animation/AnimatedDiagram';
import { useFrames, type Frames } from '../diagrams/animation/useFrames';
import { GuideText } from '../guide/GuideText';
import { LoopMachineScene } from './LoopMachineScene';
import { MachineScene } from './MachineScene';
import { MemoryScene } from './MemoryScene';
import { RaceScene } from './RaceScene';
import { RangeMeterScene } from './RangeMeterScene';

export interface SceneDrawProps {
  state: SceneState;
  prev: SceneState | null;
  params: Record<string, unknown>;
  beat: Beat;
  frames: Frames;
}

const DRAW: Record<string, (p: SceneDrawProps) => ReactNode> = {
  'loop-machine': (p) => <LoopMachineScene {...p} />,
  race: (p) => <RaceScene {...p} />,
  machine: (p) => <MachineScene {...p} />,
  'range-meter': (p) => <RangeMeterScene {...p} />,
  memory: (p) => <MemoryScene {...p} />,
};

const ANSWERS_KEY = 'dsa-notebook:checkpoints:v1';

type Answers = Record<string, number>;
function loadAnswers(): Answers {
  try {
    const raw: unknown = JSON.parse(readStorage(ANSWERS_KEY) ?? '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Answers) : {};
  } catch {
    return {};
  }
}
function saveAnswer(key: string, choice: number): void {
  writeStorage(ANSWERS_KEY, JSON.stringify({ ...loadAnswers(), [key]: choice }));
}

interface Props {
  scene: Scene;
  /** "class-06/tle-assume": where the checkpoint answers are remembered. */
  storeKey: string;
}

export function SceneView({ scene, storeKey }: Props) {
  const mode = useLearnMode();
  const run = useMemo(() => runScene(scene), [scene]);
  const durations = scene.beats.map((b) => Math.max(1800, b.ms ?? 1500));
  const frames = useFrames(scene.beats.length, { autoplay: true }, { durations, resetKey: storeKey, initialStepByStep: false, startFirst: true });
  const k = frames.frame;
  const beat = scene.beats[k] as Beat;
  const state = run.states[k] ?? {};
  const prev = k > 0 ? (run.states[k - 1] ?? null) : null;

  // checkpoint: this visit's answer (a new visit to the beat asks again, unless answered right before)
  const [answer, setAnswer] = useState<{ beat: number; choice: number } | null>(null);
  const [remembered, setRemembered] = useState<Answers>(loadAnswers);
  const cp = beat.checkpoint;
  const cpKey = `${storeKey}#${k}`;
  const rightBefore = cp !== undefined && remembered[cpKey] === cp.correct;
  const choice = answer?.beat === k ? answer.choice : null;
  // the question is open until it is answered right (a wrong answer offers "Watch again" / "Continue")
  const held = cp !== undefined && mode === 'learn' && !rightBefore && choice !== cp.correct;

  // the checkpoint stops playback
  const { pause } = frames;
  useEffect(() => {
    if (held && frames.playing) pause();
  }, [held, frames.playing, pause]);

  const pick = (c: number) => {
    if (!cp) return;
    setAnswer({ beat: k, choice: c });
    saveAnswer(cpKey, c);
    setRemembered(loadAnswers());
    // right: "Right! {why}" stays for this beat's time, then playback continues
    if (c === cp.correct && k < scene.beats.length - 1) frames.play();
  };
  const replay = () => {
    if (!cp) return;
    setAnswer(null);
    frames.goTo(cp.replayFrom);
    frames.play();
  };
  const carryOn = () => {
    setAnswer(null);
    setRemembered((r) => ({ ...r, [cpKey]: cp?.correct ?? 0 }));
    if (k < scene.beats.length - 1) frames.play();
  };

  // while a question is open, ▶ and ▶| wait for the answer
  const shown: Frames = held ? { ...frames, isLast: true, playing: false, next: () => undefined, play: () => undefined } : frames;

  const bubbleContent = cp ? <CheckpointBubble cp={cp} mode={mode} choice={choice} rightBefore={rightBefore} onPick={pick} onReplay={replay} onContinue={carryOn} /> : undefined;
  const draw = DRAW[scene.kind];
  return (
    <div className="scene" data-scene={scene.kind}>
      <AnimatedDiagram frames={shown} narration={run.says[k] ?? ''} who={beat.who ?? ''} anchorId={beat.at ?? null} bubbleContent={bubbleContent}>
        {draw ? draw({ state, prev, params: scene.params, beat, frames }) : null}
      </AnimatedDiagram>
    </div>
  );
}

function CheckpointBubble({ cp, mode, choice, rightBefore, onPick, onReplay, onContinue }: { cp: Checkpoint; mode: 'learn' | 'revise'; choice: number | null; rightBefore: boolean; onPick: (c: number) => void; onReplay: () => void; onContinue: () => void }) {
  const right = cp.options[cp.correct] ?? '';
  if (mode === 'revise' || rightBefore) {
    return (
      <div aria-live="polite" className="checkpoint">
        <p className="checkpoint__q">
          <GuideText text={cp.q} />
        </p>
        <p className="checkpoint__answer">
          <GuideText text={`**${right}**: ${cp.why}`} />
        </p>
      </div>
    );
  }
  if (choice !== null) {
    const ok = choice === cp.correct;
    return (
      <div aria-live="polite" className={`checkpoint ${ok ? 'is-right' : 'is-wrong'}`}>
        <p className="checkpoint__q">
          <GuideText text={ok ? `**Right!** ${cp.why}` : `Not quite. ${cp.why}`} />
        </p>
        {!ok && (
          <div className="checkpoint__actions">
            <button type="button" className="checkpoint__btn is-primary" onClick={onReplay}>
              Watch that part again
            </button>
            <button type="button" className="checkpoint__btn" onClick={onContinue}>
              Continue
            </button>
          </div>
        )}
      </div>
    );
  }
  return (
    <div aria-live="polite" className="checkpoint">
      <p className="checkpoint__tag">Check</p>
      <p className="checkpoint__q">
        <GuideText text={cp.q} />
      </p>
      <div className="checkpoint__options" role="group" aria-label="Your answer">
        {cp.options.map((o, c) => (
          <button key={o} type="button" className="checkpoint__btn" onClick={() => onPick(c)}>
            <GuideText text={o} />
          </button>
        ))}
      </div>
    </div>
  );
}
