// `order-ladder` (docs/LESSON_FORMAT.md): each term's value at one N, with a bar ∝ log₁₀(value + 1).
// Frames: one per term (row appears, bar grows), then the whole chain. `interactive` adds an N slider
// (1 … 100, Extra style) that marks any pair out of order in red.

import { motion } from 'motion/react';
import { useId, useMemo, useState } from 'react';
import { ladderRows, outOfOrder, type LadderRow } from '../../lib/growth';
import type { OrderLadderDiagram as OrderLadderData } from '../../types/lesson';
import { ExtraLabel } from '../lesson/ExtraBox';
import { MathText } from '../lesson/MathText';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { transitionFor, useFrames } from './animation/useFrames';
import { useNarration } from './diagramContext';

export function OrderLadderDiagram({ diagram }: { diagram: OrderLadderData }) {
  const narration = useNarration(diagram);
  const frames = useFrames(diagram.terms.length + 1, diagram.animation);
  const [tryN, setTryN] = useState<number | null>(null);
  const trying = diagram.interactive === true && frames.isLast && tryN !== null;
  const n = trying ? (tryN as number) : diagram.n;
  const rows = useMemo(() => ladderRows(diagram, n), [diagram, n]);
  const bad = new Set(outOfOrder(rows));
  const maxLog = Math.max(...rows.map((r) => r.log), 1);
  const shown = frames.isLast ? rows.length : frames.frame + 1;
  const sliderId = useId();

  return (
    <AnimatedDiagram frames={frames} narration={narration[frames.frame]}>
      <div className="oladder">
        <p className="oladder__head">
          Values at <strong>N = {n}</strong> <span className="oladder__scale">(bars: log scale)</span>
        </p>
        <ol className="oladder__rows">
          {rows.map((r, k) => (
            <Row key={k} row={r} visible={k < shown} current={!frames.isLast && k === frames.frame} bad={bad.has(k)} width={(r.log / maxLog) * 100} expand={diagram.expand?.find((e) => e.term === k)?.text} n={n} transition={transitionFor(frames, { duration: 0.5, ease: 'easeOut' })} />
          ))}
        </ol>
        {frames.isLast && (
          <p className="oladder__chain flash">
            {rows.map((r, k) => (
              <span key={k} className={bad.has(k) ? 'is-bad' : undefined}>
                {k > 0 && <span className="oladder__lt">{bad.has(k) ? ' > ' : ' < '}</span>}
                <MathText text={r.label} />
              </span>
            ))}
          </p>
        )}
        {diagram.interactive && frames.isLast && (
          <div className="extra-box oladder__try">
            <ExtraLabel title="Try it" />
            <label htmlFor={sliderId}>
              N = <strong>{n}</strong>
            </label>
            <input id={sliderId} type="range" min={1} max={100} value={n} onChange={(e) => setTryN(Number(e.target.value))} />
            <p className="extra-box__line" aria-live="polite">
              {bad.size === 0
                ? `At N = ${n} every term is bigger than the one before it.`
                : [...bad].map((k) => `${rows[k - 1]?.label} (${rows[k - 1]?.text}) > ${rows[k]?.label} (${rows[k]?.text}): out of order at N = ${n}.`).join(' ')}
            </p>
          </div>
        )}
      </div>
    </AnimatedDiagram>
  );
}

function Row({ row, visible, current, bad, width, expand, n, transition }: { row: LadderRow; visible: boolean; current: boolean; bad: boolean; width: number; expand?: string; n: number; transition: object }) {
  return (
    <li className={`oladder__row${visible ? '' : ' is-future'}${current ? ' is-current' : ''}${bad ? ' is-bad' : ''}`} aria-hidden={!visible}>
      <span className="oladder__label">
        <MathText text={row.label} />
      </span>
      <span className="oladder__value">
        {row.text}
        {bad && <span className="oladder__bad"> out of order at N = {n}</span>}
      </span>
      <span className="oladder__track" aria-hidden="true">
        <motion.span className="oladder__bar" initial={false} animate={{ width: visible ? `${Math.max(1, width)}%` : '0%' }} transition={transition} />
      </span>
      {expand && <span className="oladder__expand">{expand}</span>}
    </li>
  );
}
