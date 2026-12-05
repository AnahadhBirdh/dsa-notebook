// The animation area of showcase scenes 2–5: the scene's state from the Learn mode engine at this
// beat, drawn by its kind's component (520 × 300, the same box as the tray).
import type { SceneState } from '../../scenes/types';
import { CallStackScene } from '../scenes/CallStackScene';
import { GridFillScene } from '../scenes/GridFillScene';
import { HalvingRowsScene } from '../scenes/HalvingRowsScene';
import { LoopTilesScene } from '../scenes/LoopTilesScene';

export function ShowcaseStage({ kind, state, params }: { kind: string; state: SceneState | undefined; params: Record<string, unknown> }) {
  if (!state) return <svg className="scene-svg" viewBox="0 0 520 300" aria-hidden="true" />;
  if (kind === 'loop-machine') return <LoopTilesScene state={state} params={params} />;
  if (kind === 'halving-rows') return <HalvingRowsScene state={state} />;
  if (kind === 'grid-fill') return <GridFillScene state={state} />;
  if (kind === 'call-stack') return <CallStackScene state={state} />;
  return (
    <svg className="scene-svg" viewBox="0 0 520 300" role="img" aria-label={`Unknown scene kind ${kind}`}>
      <text x={260} y={150} textAnchor="middle" className="scene-caption">
        Unknown scene kind: {kind}
      </text>
    </svg>
  );
}
