// `range-meter`: an array sketch, the sum on a gauge, an int box and a long long box (the sum snaps
// in green, or spills out red), and an odometer that shows int wrap-around.
import { motion } from 'motion/react';
import { formatSceneNumber } from '../../lib/formatSceneNumber';
import { transitionFor } from '../diagrams/animation/useFrames';
import type { SceneDrawProps } from './SceneView';

const big = (v: unknown): bigint | null => (typeof v === 'bigint' ? v : typeof v === 'number' ? BigInt(v) : null);

export function RangeMeterScene({ state, frames }: SceneDrawProps) {
  const len = Number(big(state.arrayLen) ?? 0n);
  const fill = big(state.fill);
  const sum = big(state.sum);
  const type = state.type as string | null;
  const fits = state.fits as string | null;
  const t = transitionFor(frames, { duration: 0.5, ease: 'easeOut' });
  const odo = big(state.odometer) ?? 0n;
  const odoText = (odo < 0n ? '-' : '+') + (odo < 0n ? -odo : odo).toString().padStart(10, '0');
  // the gauge: |sum| on a log scale from 1 to 10¹⁹ (int's limit and long long's marked)
  const pos = (x: bigint | null) => (x === null ? 0 : Math.min(1, Math.log10(Number(x < 0n ? -x : x) + 1) / 19));
  return (
    <div className="range">
      <div className="range__array" data-anchor="array" aria-label={`Array of ${len} elements${fill !== null ? `, each ${fill}` : ''}`}>
        <span className="range__label">Array{len ? `: ${formatSceneNumber(len)} element${len === 1 ? '' : 's'}` : ''}</span>
        <div className="range__boxes">
          {Array.from({ length: Math.min(len, 12) }, (_, k) => (
            <motion.span key={k} className="range__box" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={transitionFor(frames, { duration: 0.2, delay: k * 0.03 })}>
              {fill !== null ? formatSceneNumber(fill) : ''}
            </motion.span>
          ))}
          {len > 12 && <span className="range__more">… {formatSceneNumber(len - 12)} more</span>}
          {len === 0 && <span className="pg-muted">(not built yet)</span>}
        </div>
      </div>
      <div className="range__sum" data-anchor="sum">
        <span className="range__label">Sum</span>
        <strong>{sum !== null ? formatSceneNumber(sum) : '—'}</strong>
        <div className="range__gauge" aria-hidden="true">
          <motion.span className={`range__needle${sum !== null && sum < 0n ? ' is-neg' : ''}`} initial={false} animate={{ left: `${pos(sum) * 100}%` }} transition={t} />
          <span className="range__mark" style={{ left: `${pos(2147483647n) * 100}%` }}>int max</span>
          <span className="range__mark" style={{ left: `${pos(9223372036854775807n) * 100}%` }}>long long max</span>
        </div>
      </div>
      <div className="range__types">
        <div className={`range__type${type === 'int' ? (fits === 'fits' ? ' is-fits' : ' is-spill') : ''}`} data-anchor="int">
          <span className="range__label">int</span>
          <span>−2,147,483,648 … 2,147,483,647</span>
          {type === 'int' && <strong>{fits}</strong>}
        </div>
        <div className={`range__type${type === 'long' ? (fits === 'fits' ? ' is-fits' : ' is-spill') : ''}`} data-anchor="long">
          <span className="range__label">long long</span>
          <span>± 9.2 × 10¹⁸</span>
          {type === 'long' && <strong>{fits}</strong>}
        </div>
      </div>
      <div className={`range__odo${odo < 0n ? ' is-wrapped' : ''}`} data-anchor="odometer" aria-label={`int odometer: ${formatSceneNumber(odo)}`}>
        <span className="range__label">int s</span>
        <span className="range__digits" aria-hidden="true">
          {odoText.split('').map((d, k) => (
            <motion.span key={`${k}-${d}`} className="range__digit" initial={{ y: -8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={transitionFor(frames, { duration: 0.25, delay: k * 0.03 })}>
              {d}
            </motion.span>
          ))}
        </span>
        <strong>{formatSceneNumber(odo)}</strong>
      </div>
    </div>
  );
}
