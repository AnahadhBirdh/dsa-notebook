// `race`: loops race in lanes. Up to 40 iterations are dots; past that a bar on a shared log scale.
import { motion } from 'motion/react';
import { formatSceneNumber } from '../../lib/formatSceneNumber';
import { transitionFor } from '../diagrams/animation/useFrames';
import type { SceneDrawProps } from './SceneView';

export function RaceScene({ state, params, frames }: SceneDrawProps) {
  const lanes = params.lanes as { label: string; expr: string }[];
  const counts = lanes.map((_, k) => state[`count:${k}`] as number);
  const top = Math.max(10, ...counts);
  const t = transitionFor(frames, { duration: 0.6, ease: 'easeOut' });
  return (
    <div className="race">
      <p className="race__dial" data-anchor="dial">
        N = <motion.strong key={String(state.n)} initial={{ scale: 1.3 }} animate={{ scale: 1 }} transition={t}>{formatSceneNumber(state.n as number)}</motion.strong>
      </p>
      {lanes.map((l, k) => {
        const c = counts[k] ?? 0;
        return (
          <div key={k} className="race__lane" data-anchor={`lane:${k}`}>
            <p className="race__label">
              {l.label} <strong className="race__count">{formatSceneNumber(c)}</strong> iterations
            </p>
            {c <= 40 ? (
              <div className="race__dots" aria-hidden="true">
                {Array.from({ length: c }, (_, d) => (
                  <motion.span key={d} className="race__dot" initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} transition={transitionFor(frames, { duration: 0.2, delay: Math.min(d * 0.02, 0.8) })} />
                ))}
              </div>
            ) : (
              <div className="race__bar" aria-hidden="true">
                <motion.span className="race__fill" initial={false} animate={{ width: `${Math.max(2, (Math.log10(c + 1) / Math.log10(top + 1)) * 100)}%` }} transition={t} />
              </div>
            )}
          </div>
        );
      })}
      <p className="race__note">Bars use a log scale: each step right is 10× more.</p>
    </div>
  );
}
