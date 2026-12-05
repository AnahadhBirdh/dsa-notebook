import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { scrollWithin } from '../../../lib/scrollWithin';
import { Bubble } from '../../guide/Bubble';
import { useDiagramContext } from '../diagramContext';
import { AnimationControls } from './AnimationControls';
import type { Frames } from './useFrames';
import { registerPlayer, unregisterPlayer, updatePlayer } from '../../../lib/playerBus';
import { useLaneCode } from '../../../lib/laneCode';
import { useCodeHighlight } from '../../../lib/codeHighlight';
import { useStatePanelData } from '../../../lib/statePanel';
import { StatePanel } from '../../lesson/StatePanel';
import { VariablesPanel } from '../../lesson/VariablesPanel';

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
  /** Under the bubble in the narration lane: a result card and figure tiles. */
  laneExtras?: ReactNode;
}

const START_HINT = 'Press ▶ to start, or use ▶| to go one step at a time.';

/** Stage + dialog bubble (in its own lane) + control bar: the same frame for every animated diagram type. */
export function AnimatedDiagram({ frames, narration, children, who, anchorId, bubbleContent, laneExtras }: AnimatedDiagramProps) {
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
  // the lesson page's Space key and step strip follow this animation (lib/playerBus.ts)
  const playerId = useRef<number | null>(null);
  const { togglePlay, frame, count, playing, next, prev, restart } = frames;
  useEffect(() => {
    const id = registerPlayer({ toggle: togglePlay, next, prev, restart }, { frame, count, playing });
    playerId.current = id;
    return () => unregisterPlayer(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- registered once; kept current below
  }, []);
  useEffect(() => {
    if (playerId.current !== null) updatePlayer(playerId.current, { toggle: togglePlay, next, prev, restart }, { frame, count, playing });
  }, [togglePlay, next, prev, restart, frame, count, playing]);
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

  const body = useRef<HTMLDivElement>(null);
  const laneCode = useLaneCode();
  // which lane (UI v2.1 section 2): beside the scene when the stage body is wide enough for both
  // (scene ≥ 320 px + the 280 px lane), else under it
  useLayoutEffect(() => {
    const h = body.current;
    if (!h) return;
    const decide = () => h.classList.toggle('has-side-lane', h.clientWidth >= 600);
    decide();
    const ro = new ResizeObserver(decide);
    ro.observe(h);
    return () => ro.disconnect();
  }, []);
  const showBubble = Boolean(text || opening || bubbleContent);
  const { variables } = useCodeHighlight();
  const panel = useStatePanelData();
  const laneState = variables ? (
    <section className="lane-state is-vars" aria-label="Variables">
      <VariablesPanel rows={variables} />
    </section>
  ) : panel && panel.rows.length > 0 ? (
    <StatePanel className="lane-state" />
  ) : null;
  return (
    <div className="anim">
      {/* the stage body: scene + lane; the pointer overlay is drawn inside it (Bubble) */}
      <div ref={body} className="anim__body">
        <div ref={stage} className="anim__stage">
          {children}
        </div>
        {(showBubble || laneExtras || laneCode || laneState) && (
          <div className="bubble-lane">
            {showBubble && (
              <Bubble stage={stage} host={body} who={who ?? (/^Line (\d+)\b/.exec(text)?.[0] ?? `Step ${frames.frame + 1}`)} text={text} opening={opening} flashKey={frames.frame} anchorId={anchorId} noAnchor={frames.frame === 0 && opening !== undefined && text === ''} beat={{ index: frames.frame, count: frames.count }}>
                {bubbleContent}
              </Bubble>
            )}
            {laneExtras && <div className="lane-extras">{laneExtras}</div>}
            {laneCode && <div className="lane-code">{laneCode}</div>}
            {/* UI v2.2 section 5: the live state panel, directly under the code box */}
            {laneState}
          </div>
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
