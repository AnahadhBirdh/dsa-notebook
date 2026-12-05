import { useEffect, useRef, type ReactNode } from 'react';
import { scrollWithin } from '../../../lib/scrollWithin';
import { Bubble } from '../../guide/Bubble';
import { useDiagramContext } from '../diagramContext';
import { AnimationControls } from './AnimationControls';
import type { Frames } from './useFrames';

interface AnimatedDiagramProps {
  frames: Frames;
  /** The current frame's narration (from useNarration). */
  narration?: string;
  children: ReactNode;
  /** The bubble's speaker label ("Loop i", "Line 4"); default "Step {frame}". */
  who?: string;
  /** A scene's anchor id for this frame (else the diagram's marked element). */
  anchorId?: string | null;
  /** Replaces the bubble's text (a checkpoint question). */
  bubbleContent?: ReactNode;
}

const START_HINT = 'Press ▶ to start, or use ▶| to go one step at a time.';

/** Stage + dialog bubble (in its own lane) + control bar: the same frame for every animated diagram type. */
export function AnimatedDiagram({ frames, narration, children, who, anchorId, bubbleContent }: AnimatedDiagramProps) {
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
      <div className="anim__body">
        <div ref={stage} className="anim__stage">
          {children}
        </div>
        {(text || opening || bubbleContent) && (
          <Bubble stage={stage} who={who ?? (/^Line (\d+)\b/.exec(text)?.[0] ?? `Step ${frames.frame + 1}`)} text={text} opening={opening} flashKey={frames.frame} anchorId={anchorId} noAnchor={frames.frame === 0 && opening !== undefined && text === ''}>
            {bubbleContent}
          </Bubble>
        )}
      </div>
      {/* controls: on a code step they stay visible while the picture scrolls */}
      {frames.count > 1 && (
        <div className="anim__dock">
          <AnimationControls frames={frames} />
        </div>
      )}
    </div>
  );
}
