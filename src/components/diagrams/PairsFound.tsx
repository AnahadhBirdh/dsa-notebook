// Pair colours for the pairs code (factor-scan pairs mode, algo-race): when a pair (i, n/i) is
// found, i and n/i get the same numbered, coloured badge, and a chip is added to a
// "Pairs found" row: "1 & 36", "2 & 18", …, "6 (i == N/i)".
// The badge NUMBER says which pair a cell belongs to, so colour is never the only signal.

import { AnimatePresence, motion } from 'motion/react';
import type { FoundPair } from '../../lib/factors';
import { pairClass, pairLabel } from './pairColors';

interface PairsFoundRowProps {
  pairs: FoundPair[];
  instant?: boolean;
}

export function PairsFoundRow({ pairs, instant = false }: PairsFoundRowProps) {
  return (
    <div className="pairs-found">
      <span className="pairs-found__label">Pairs found:</span>
      <ol className="pairs-found__list">
        <AnimatePresence initial={false}>
          {pairs.map((pair) => (
            <motion.li
              key={pair.i}
              className={`pair-chip ${pairClass(pair.index)}`}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={instant ? { duration: 0 } : { duration: 0.25 }}
            >
              <span className="pair-badge" aria-hidden="true">
                {pair.index + 1}
              </span>
              <span>{pairLabel(pair)}</span>
            </motion.li>
          ))}
        </AnimatePresence>
        {pairs.length === 0 && <li className="pairs-found__none">none yet</li>}
      </ol>
    </div>
  );
}
