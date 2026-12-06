// `power-ladder` (animated, computed): a logarithm by climbing powers of the base
// (docs/LESSON_FORMAT.md). Frame k shows base^1 … base^k as chips and a bar of length base^k on a
// number line that also marks the target. It stops when a power equals the target (exact) or first
// passes it (between two powers). Values computed in src/lib/narration.ts (ladderPowers).

import { motion } from 'motion/react';
import { ladderPowers, subscript } from '../../lib/narration';
import type { PowerLadderDiagram as PowerLadderData } from '../../types/lesson';
import { MathText } from '../lesson/MathText';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { transitionFor, useFrames } from './animation/useFrames';
import { useNarration } from './diagramContext';

export function PowerLadderDiagram({ diagram }: { diagram: PowerLadderData }) {
  const { base, target } = diagram;
  const powers = ladderPowers(base, target);
  const narration = useNarration(diagram);
  const frames = useFrames(powers.length, diagram.animation);
  const value = powers[frames.frame] ?? base;
  const max = Math.max(target, powers[powers.length - 1] ?? target);
  const done = frames.frame === powers.length - 1;
  const exact = done && value === target;
  const k = frames.frame + 1;

  const tiles = [
    { label: 'POWER', value: `${base}^${k} = ${value}` },
    { label: 'TARGET', value: String(target), tone: exact ? ('good' as const) : undefined },
  ];
  return (
    <AnimatedDiagram frames={frames} narration={narration[frames.frame]} tiles={tiles}>
      <div className="ladder">
        <ol className="ladder__chips">
          {powers.map((p, i) => (
            <li
              key={i}
              className={`ladder__chip${i === frames.frame ? ' is-current' : ''}${i > frames.frame ? ' is-future' : ''}${p > target ? ' is-past' : ''}`}
              aria-hidden={i > frames.frame}
            >
              <MathText text={`${base}^${i + 1}`} /> = {p}
            </li>
          ))}
        </ol>
        <div className="ladder__track" aria-hidden="true">
          <motion.div
            className={`ladder__bar${value > target ? ' is-past' : ''}${value === target ? ' is-exact' : ''}`}
            initial={false}
            animate={{ width: `${(value / max) * 100}%` }}
            transition={transitionFor(frames, { duration: 0.5, ease: 'easeOut' })}
          />
          <span className="ladder__target" style={{ left: `calc(${Math.min(1, target / max) * 100}% - ${Math.min(1, target / max) * 3}px)` }}>
            {/* Near an end of the bar the label hangs inwards, so it never leaves the screen. */}
            <span
              className="ladder__target-label"
              style={{ transform: `translateX(-${Math.round(Math.min(1, Math.max(0, target / max)) * 100)}%)` }}
            >
              target {target}
            </span>
          </span>
        </div>
        <p className="ladder__scale" aria-hidden="true">
          <span>0</span>
          <span>{max}</span>
        </p>
        {done && (
          <p className="ladder__result flash">
            log{subscript(base)}({target}) {exact ? `= ${k}` : `≈ ${k - 1}`}
          </p>
        )}
      </div>
    </AnimatedDiagram>
  );
}
