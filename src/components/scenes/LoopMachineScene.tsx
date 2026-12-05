// `loop-machine`: the loop variable is a token on a number track; the gate checks the condition, the
// body box lights when the body runs, the update arrow moves the token, a counter counts iterations.
import { motion } from 'motion/react';
import { formatSceneNumber } from '../../lib/formatSceneNumber';
import { transitionFor } from '../diagrams/animation/useFrames';
import type { SceneDrawProps } from './SceneView';

export function LoopMachineScene({ state, params, frames }: SceneDrawProps) {
  const track = params.track as [number, number];
  const value = state.value as number | null;
  const bound = state.bound as number;
  const from = Math.min(track[0], value ?? track[0]);
  const to = Math.max(track[1], bound + 1, value ?? track[1]);
  const cells = Array.from({ length: to - from + 1 }, (_, k) => from + k);
  const phase = state.phase as string;
  const result = state.checkResult as boolean | null;
  const t = transitionFor(frames, { duration: 0.4, ease: 'easeOut' });
  const at = value === null ? null : cells.indexOf(value);
  return (
    <div className="lm" aria-label={`Loop machine: ${String(params.var)} = ${value ?? 'not set yet'}, ${String(state.rounds)} iterations`}>
      <div className="lm__row">
        <div className={`lm__gate${phase === 'check' || phase === 'done' ? ' is-on' : ''}${result === false ? ' is-no' : result ? ' is-yes' : ''}`} data-anchor="gate">
          <span className="lm__label">Gate</span>
          <code>{String(params.var)} {String(params.cond)} {formatSceneNumber(bound)}</code>
          <strong>{state.check ? `${String(state.check)} → ${result ? 'yes' : 'no'}` : '—'}</strong>
        </div>
        <div className={`lm__body${phase === 'body' || (phase === 'update' && (state.rounds as number) > 0) ? ' is-on' : ''}`} data-anchor="body">
          <span className="lm__label">Body</span>
          <code>{String(params.body)}</code>
        </div>
        <div className={`lm__update${phase === 'update' ? ' is-on' : ''}`} data-anchor="update">
          <span className="lm__label">Update</span>
          <code>
            {String(params.var)}
            {String(params.update)}
          </code>
        </div>
        <div className="lm__counter" data-anchor="counter">
          <span className="lm__label">Iterations</span>
          <motion.strong key={String(state.rounds)} initial={{ scale: 1.3 }} animate={{ scale: 1 }} transition={t}>
            {formatSceneNumber(state.rounds as number)}
          </motion.strong>
        </div>
      </div>
      <div className="lm__track" data-anchor="track" style={{ gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }}>
        {cells.map((c) => (
          <span key={c} className={`lm__cell${c === bound ? ' is-bound' : ''}${(state.history as string[] | undefined)?.includes(String(c)) ? ' is-seen' : ''}`}>
            {c}
          </span>
        ))}
        {at !== null && at >= 0 && (
          <motion.span
            className="lm__token"
            data-anchor="token"
            initial={false}
            animate={{ left: `calc(${(at / cells.length) * 100}% + ${100 / cells.length / 2}% - 18px)` }}
            transition={t}
          >
            {String(params.var)}
          </motion.span>
        )}
      </div>
      <p className="lm__legend">
        N = <strong>{formatSceneNumber(state.n as number)}</strong> · the token is <code>{String(params.var)}</code>
      </p>
    </div>
  );
}
