import type { ReactNode } from 'react';
import { NarrationBox } from '../../guide/NarrationBox';
import { useDiagramContext } from '../diagramContext';
import { AnimationControls } from './AnimationControls';
import type { Frames } from './useFrames';

interface AnimatedDiagramProps {
  frames: Frames;
  /** The current frame's narration (from useNarration). */
  narration?: string;
  children: ReactNode;
}

const START_HINT = 'Press ▶ to start, or use ▶| to go one step at a time.';

/** Stage + narration box + control bar: the same frame for every animated diagram type. */
export function AnimatedDiagram({ frames, narration, children }: AnimatedDiagramProps) {
  const context = useDiagramContext();
  const diagram = context?.step.diagram;
  const hasIntro = diagram !== undefined && 'animation' in diagram && diagram.animation?.intro !== undefined;
  // Frame 1 without an opening line and not playing by itself: tell the reader how to start.
  const hint = frames.frame === 0 && !frames.playing && !frames.autoplays && !hasIntro && frames.count > 1;
  const text = [hint ? START_HINT : '', narration ?? ''].filter(Boolean).join('\n');

  return (
    <div className="anim">
      <div className="anim__stage">{children}</div>
      {text && <NarrationBox text={text} flashKey={frames.frame} />}
      {frames.count > 1 && <AnimationControls frames={frames} />}
    </div>
  );
}
