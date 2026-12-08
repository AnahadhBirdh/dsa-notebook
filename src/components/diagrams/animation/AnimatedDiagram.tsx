import helpText from '../../../data/help-text.json';
import { Help } from '../../layout/Help';
import { useContext, useEffect, useRef, type ReactNode } from 'react';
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
import { MathText } from '../../lesson/MathText';
import { howToRead } from '../../../lib/howToRead';
import { CounterTiles, type CounterTile } from './CounterTiles';
import { SceneKeyExtraContext, useV25Page } from '../../../lib/v25';
import { SceneFit } from './SceneFit';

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
  /** Under the scene: a result card and figure tiles. */
  laneExtras?: ReactNode;
  /** Under the scene: the type's counter tiles (UI v2.4). */
  tiles?: CounterTile[];
  /** The KEY lines, when the picture is not the step diagram's own (a Learn scene). */
  keyLines?: string[];
}

const START_HINT = 'Press ▶ to start, or use ▶| to go one step at a time.';

/** Stage + dialog bubble (in its own lane) + control bar: the same frame for every animated diagram type. */
export function AnimatedDiagram({ frames, narration, children, who, anchorId, bubbleContent, laneExtras, tiles, keyLines: ownKey }: AnimatedDiagramProps) {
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
  // UI v2.5: in the lesson page the code and the Variables live in the side column
  const v25 = useV25Page();
  const laneCodeFound = useLaneCode();
  const laneCode = v25 ? null : laneCodeFound;
  const showBubble = Boolean(text || opening || bubbleContent);
  const { variables } = useCodeHighlight();
  const panel = useStatePanelData();
  const laneState = v25 ? null : variables ? (
    <section className="lane-state is-vars" aria-label="Variables">
      <VariablesPanel rows={variables} />
    </section>
  ) : panel && panel.rows.length > 0 ? (
    <StatePanel className="lane-state" />
  ) : null;
  // How to read it (UI v2.4): the diagram's own `key` lines, else the type's default
  const keyExtra = useContext(SceneKeyExtraContext);
  const keyLines = [...(ownKey ?? howToRead(diagram)), ...(keyExtra ? [keyExtra] : [])];
  return (
    <div className="anim v24-anim">
      {/* UI v2.4: one scene card: the bubble bar on top (never over the picture), the scene, the
          counter tiles; the code and the live values go under the card. The card is the pointer
          overlay's coordinate system (Bubble). */}
      <section ref={body} className="anim__body v24-card" aria-label="Scene">
        <div className="v24-bar">
          {showBubble && (
            <Bubble stage={stage} host={body} who={who ?? (/^Line (\d+)\b/.exec(text)?.[0] ?? `Step ${frames.frame + 1}`)} text={text} opening={opening} flashKey={frames.frame} anchorId={anchorId} noAnchor={frames.frame === 0 && opening !== undefined && text === ''} beat={{ index: frames.frame, count: frames.count }}>
              {bubbleContent}
            </Bubble>
          )}
          {frames.count > 1 && (
            <div className="anim__dock">
              <AnimationControls frames={frames} compact={v25} />
            </div>
          )}
        </div>
        <div ref={stage} className="anim__stage v24-scene">
          {v25 && frames.locked && <p className="v25-lock" data-overflow-ok="">🔒 Answer the question first (the ? Question chip) to unlock Play.</p>}
          {v25 ? (
            <SceneFit resetKey={context?.step.id ?? ''} hasKey={keyLines.length > 0}>
              {children}
            </SceneFit>
          ) : (
            children
          )}
          {keyLines.length > 0 && (
            <div className="v24-key" data-zone="labels">
              <p className="v24-key__title">{v25 ? 'KEY' : 'HOW TO READ IT'} <Help label="Key" text={helpText.features.key} /></p>
              {keyLines.map((l, k) => (
                <p key={k} className="v24-key__line" data-overflow-ok="" title={l}>
                  <MathText text={l} />
                </p>
              ))}
            </div>
          )}
        </div>
        {(laneExtras || (tiles && tiles.length > 0)) && (
          <div className="v24-tiles lane-extras">
            {laneExtras}
            {tiles && <CounterTiles tiles={tiles} />}
          </div>
        )}
      </section>
      {(laneCode || laneState) && (
        <div className={`v24-under${laneCode ? '' : ' is-single'}`}>
          {laneCode && <div className="v24-code lane-code">{laneCode}</div>}
          {laneState && <div className="v24-vars">{laneState}</div>}
        </div>
      )}
    </div>
  );
}
