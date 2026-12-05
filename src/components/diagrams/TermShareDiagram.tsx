// `term-share` (docs/LESSON_FORMAT.md): how much of the total each term is, for growing N.
// One frame per N: a 100% stacked bar with each term's value and share. `interactive` adds an N slider
// over 10¹ … 10⁹ (Extra style).

import { motion } from 'motion/react';
import { useId, useMemo, useState } from 'react';
import { shareText, shares } from '../../lib/growth';
import { formatNumber } from '../../lib/mathExpr';
import type { TermShareDiagram as TermShareData } from '../../types/lesson';
import { ExtraLabel } from '../lesson/ExtraBox';
import { MathText } from '../lesson/MathText';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { transitionFor, useFrames } from './animation/useFrames';
import { useNarration } from './diagramContext';

/** Slider sizes: 10, 20, 50, 100, 200, 500, … 10⁹. */
const SHARE_SIZES = Array.from({ length: 9 }, (_, e) => [1, 2, 5].map((m) => m * 10 ** (e + 1)))
  .flat()
  .filter((v) => v <= 1e9);

const TONES = ['tshare__seg--0', 'tshare__seg--1', 'tshare__seg--2', 'tshare__seg--3'];

export function TermShareDiagram({ diagram }: { diagram: TermShareData }) {
  const narration = useNarration(diagram);
  const frames = useFrames(diagram.ns.length, diagram.animation);
  const [tryIndex, setTryIndex] = useState<number | null>(null);
  const trying = diagram.interactive === true && frames.isLast && tryIndex !== null;
  const n = trying ? (SHARE_SIZES[tryIndex as number] ?? 10) : (diagram.ns[frames.frame] ?? 10);
  const parts = useMemo(() => shares(diagram, n), [diagram, n]);
  const total = parts.reduce((a, b) => a + b.value, 0);
  const sliderId = useId();
  const t = transitionFor(frames, { duration: 0.5, ease: 'easeOut' });

  return (
    <AnimatedDiagram frames={frames} narration={narration[frames.frame]}>
      <div className="tshare">
        <p className="tshare__head">
          N = <strong>{formatNumber(n)}</strong> · total {formatNumber(total)}
        </p>
        <div className="tshare__bar" role="img" aria-label={parts.map((p) => `${p.label}: ${shareText(p.share)}`).join(', ')}>
          {parts.map((p, k) => (
            <motion.span key={k} className={`tshare__seg ${TONES[k % TONES.length]}`} initial={false} animate={{ width: `${p.share}%` }} transition={t} />
          ))}
        </div>
        <ul className="tshare__legend">
          {parts.map((p, k) => (
            <li key={k}>
              <span className={`tshare__swatch ${TONES[k % TONES.length]}`} aria-hidden="true" />
              <span>
                <MathText text={p.label} /> = {formatNumber(p.value)} · <strong className="flash" key={`${n}-${k}`}>{shareText(p.share)}</strong>
              </span>
            </li>
          ))}
        </ul>
        {diagram.interactive && frames.isLast && (
          <div className="extra-box tshare__try">
            <ExtraLabel title="Try it" />
            <label htmlFor={sliderId}>
              N = <strong>{formatNumber(n)}</strong>
            </label>
            <input
              id={sliderId}
              type="range"
              min={0}
              max={SHARE_SIZES.length - 1}
              value={tryIndex ?? Math.max(0, SHARE_SIZES.indexOf(n))}
              onChange={(e) => setTryIndex(Number(e.target.value))}
              aria-valuetext={`N = ${formatNumber(n)}`}
            />
            <p className="extra-box__line" aria-live="polite">
              {parts
                .slice(1)
                .map((p) => `${p.label} is ${shareText(p.share)} of the total`)
                .join('; ')}
              .
            </p>
          </div>
        )}
      </div>
    </AnimatedDiagram>
  );
}
