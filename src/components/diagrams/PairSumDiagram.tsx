// `pair-sum` (animated, computed): the pairing trick for 1 + 2 + … + n (docs/LESSON_FORMAT.md).
// Frames: 1 S written forwards; 2 S again backwards under it; 3-5 the first, second, third column
// light up (each pair adds to n + 1); 6 the last columns too; 7 2S = n × (n + 1); 8 S = n(n + 1)/2.
//
// How the middle is drawn for a big n: only `show` terms (default 3) are drawn at each end:
// 1 2 3 … n−2 n−1 n, with one "…" column between them. The bottom row is the same columns in reverse,
// so every drawn column pairs k with n + 1 − k; the "…" column stands for all the pairs in between
// (n ≥ 7 keeps the two ends apart). For "N" the labels are written with the letter: N − 1, N + 1.

import { motion } from 'motion/react';
import type { PairSumDiagram as PairSumData } from '../../types/lesson';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { transitionFor, useFrames } from './animation/useFrames';
import { useNarration } from './diagramContext';

const GAP = '…';

/** The value k (1-based from the left) written as a number or with N. */
function term(n: number | 'N', k: number, fromEnd: boolean): string {
  if (n === 'N') return fromEnd ? (k === 0 ? 'N' : `N−${k}`) : String(k + 1);
  return String(fromEnd ? n - k : k + 1);
}

export function PairSumDiagram({ diagram }: { diagram: PairSumData }) {
  const { n } = diagram;
  const show = diagram.show ?? 3;
  const narration = useNarration(diagram);
  const frames = useFrames(8, diagram.animation);
  const f = frames.frame;

  // Columns: show terms from the left, the "…" column, show terms from the right.
  const top = typeof n === 'number' && n <= 2 * show + 1
    ? Array.from({ length: n }, (_, k) => String(k + 1))
    : [
    ...Array.from({ length: show }, (_, k) => term(n, k, false)),
    GAP,
    ...Array.from({ length: show }, (_, k) => term(n, show - 1 - k, true)),
  ];
  const bottom = [...top].reverse();
  const plus1 = n === 'N' ? 'N+1' : String(n + 1);
  // Which columns are lit: frames 3-5 light the first, second, third; frame 6 lights all of them.
  const lit = (c: number) => (f >= 5 ? top[c] !== GAP : c < show && f >= 2 + c);
  const result = n === 'N' ? 'N(N + 1) / 2' : `${n} × ${n + 1} / 2 = ${(n * (n + 1)) / 2}`;
  const fade = transitionFor(frames, { duration: 0.3 });

  return (
    <AnimatedDiagram frames={frames} narration={narration[f]} tiles={f >= 7 ? [{ label: 'SUM', value: result, tone: 'good' }] : [{ label: 'SUM', value: '…' }]}>
      <div className="pairsum">
        <div className="pairsum__grid" style={{ gridTemplateColumns: `auto repeat(${top.length}, minmax(0, 1fr))` }}>
          <span className="pairsum__label">S =</span>
          {top.map((t, c) => (
            <span key={`t${c}`} className={`pairsum__box${t === GAP ? ' is-gap' : ''}${lit(c) ? ' is-lit' : ''}`}>
              {t}
            </span>
          ))}
          <motion.span className="pairsum__label" initial={false} animate={{ opacity: f >= 1 ? 1 : 0 }} transition={fade}>
            S =
          </motion.span>
          {bottom.map((t, c) => (
            <motion.span
              key={`b${c}`}
              className={`pairsum__box${t === GAP ? ' is-gap' : ''}${lit(c) ? ' is-lit' : ''}`}
              initial={false}
              animate={{ opacity: f >= 1 ? 1 : 0, y: f >= 1 ? 0 : -8 }}
              transition={transitionFor(frames, { duration: 0.3, delay: f === 1 ? c * 0.04 : 0 })}
            >
              {t}
            </motion.span>
          ))}
          <span className="pairsum__label pairsum__label--sum" aria-hidden={f < 2}>
            {f >= 2 ? 'sum' : ''}
          </span>
          {top.map((t, c) => (
            <motion.span
              key={`s${c}`}
              className={`pairsum__sum${lit(c) && (c === f - 2 || (f === 5 && c > show)) ? ' flash' : ''}`}
              initial={false}
              animate={{ opacity: lit(c) || (t === GAP && f >= 5) ? 1 : 0 }}
              transition={fade}
            >
              {t === GAP ? GAP : plus1}
            </motion.span>
          ))}
        </div>
        <motion.p className="pairsum__line" initial={false} animate={{ opacity: f >= 6 ? 1 : 0 }} transition={fade}>
          2S = {n === 'N' ? 'N × (N + 1)' : `${n} × ${n + 1}`}
        </motion.p>
        <motion.p className={`pairsum__line pairsum__result${f === 7 ? ' flash' : ''}`} initial={false} animate={{ opacity: f >= 7 ? 1 : 0 }} transition={fade}>
          S = {result}
        </motion.p>
      </div>
    </AnimatedDiagram>
  );
}
