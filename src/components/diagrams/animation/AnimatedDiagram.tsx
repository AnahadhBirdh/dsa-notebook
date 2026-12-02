import type { ReactNode } from 'react';
import { AnimationControls } from './AnimationControls';
import type { Frames } from './useFrames';

interface AnimatedDiagramProps {
  frames: Frames;
  /** The current frame's caption (types that have one). Shown under the diagram, announced live. */
  caption?: string;
  children: ReactNode;
}

/** Stage + caption + control bar: the same frame for every animated diagram type. */
export function AnimatedDiagram({ frames, caption, children }: AnimatedDiagramProps) {
  return (
    <div className="anim">
      <div className="anim__stage">{children}</div>
      {caption !== undefined && (
        <p className="anim__caption" aria-live="polite">
          {caption}
        </p>
      )}
      {/* A single-frame diagram has nothing to play: no bar. */}
      {frames.count > 1 && <AnimationControls frames={frames} />}
    </div>
  );
}
