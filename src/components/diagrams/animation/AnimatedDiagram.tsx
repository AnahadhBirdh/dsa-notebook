import { useEffect, useRef, type ReactNode } from 'react';
import { scrollWithin } from '../../../lib/scrollWithin';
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
  // A picture taller than its box (long tables on code steps) scrolls inside itself: keep the
  // current row / cell in view. Only the picture box scrolls, never the page.
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = stage.current;
    if (!box || box.scrollHeight <= box.clientHeight + 1) return;
    const marked = box.querySelectorAll<HTMLElement>('.is-current');
    const target = marked[marked.length - 1] ?? box.querySelector<HTMLElement>('tbody tr:last-child');
    if (target) scrollWithin(target, box);
  }, [frames.frame]);
  const diagram = context?.step.diagram;
  const intro = diagram !== undefined && 'animation' in diagram ? diagram.animation?.intro : undefined;
  // Frame 1: animation.intro is its own opening line (narrationFrames put it first, on its own line).
  let opening: string | undefined;
  let text = narration ?? '';
  if (frames.frame === 0 && intro && text.startsWith(intro)) {
    opening = intro;
    text = text.slice(intro.length).replace(/^\n/, '');
  }
  // Frame 1 without an intro and not playing by itself: the opening line says how to start.
  if (frames.frame === 0 && !intro && !frames.playing && !frames.autoplays && frames.count > 1) opening = START_HINT;

  return (
    <div className="anim">
      <div ref={stage} className="anim__stage">
        {children}
      </div>
      {/* narration + controls: on a code step they stay visible while the picture scrolls */}
      <div className="anim__dock">
        {(text || opening) && <NarrationBox text={text} opening={opening} flashKey={frames.frame} />}
        {frames.count > 1 && <AnimationControls frames={frames} />}
      </div>
    </div>
  );
}
