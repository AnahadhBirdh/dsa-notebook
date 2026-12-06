// `call-stack` (docs/LEARN_MODE.md): the stack outline (open at the top) with one box per call,
// newest on top; each box shows the call on the left and its own variables on the right. A box
// that has returned turns green and shows its value. Counter: the stack depth.
import type { SceneState } from '../../scenes/types';
import { CounterCard } from './CounterCard';

interface Frame {
  call: string;
  vars: string;
  returns: string | null;
}

export function CallStackScene({ state }: { state: SceneState; params?: Record<string, unknown> }) {
  const frames = (state.frames as unknown as Frame[]) ?? [];
  return (
    <svg className="scene-svg" viewBox="0 0 520 300" role="img" aria-label={`Call stack, ${frames.length} boxes: ${frames.map((f) => f.call).join(', ')}`}>
      <path d="M120 80 V262 H400 V80" className="stack-outline" data-anchor="stack" />
      <text x={260} y={286} textAnchor="middle" className="scene-caption">
        call stack · newest box on top
      </text>
      {frames.map((f, k) => {
        const y = 206 - k * 56;
        const top = k === frames.length - 1;
        const tone = f.returns !== null ? 'is-ret' : top ? 'is-top' : '';
        return (
          <g key={`${k}-${f.call}`} className={`cs-box ${tone}`} data-anchor={top ? 'top' : undefined}>
            <rect x={132} y={y} width={256} height={50} rx={10} className="cs-box__rect" />
            {/* long variables (main: a = 10 · b = 5 · x = 100 · y = 200) go on a second line
                under the call, so they never run into it */}
            {(() => {
              const right = f.returns !== null ? `returns ${f.returns}` : f.vars;
              const long = f.call.length + right.length > 30;
              return long ? (
                <>
                  <text x={148} y={y + 21} className="cs-box__call">
                    {f.call}
                  </text>
                  <text x={148} y={y + 40} className="cs-box__vars">
                    {right}
                  </text>
                </>
              ) : (
                <>
                  <text x={148} y={y + 30} className="cs-box__call">
                    {f.call}
                  </text>
                  <text x={372} y={y + 30} textAnchor="end" className="cs-box__vars">
                    {right}
                  </text>
                </>
              );
            })()}
          </g>
        );
      })}
      <CounterCard label="DEPTH" value={String(state.depth)} />
    </svg>
  );
}
