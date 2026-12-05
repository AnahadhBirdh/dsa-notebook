// `memory`: RAM as rows of 4-byte cells. Each variable takes its cells in a zone coloured like the
// notes: input and output red, extra (auxiliary) blue; a byte counter per zone, an N dial and the
// total. An `alloc` with a `line` lights that line in the code panel.
import { motion } from 'motion/react';
import { useEffect } from 'react';
import { useCodeHighlight } from '../../lib/codeHighlight';
import { formatSceneNumber } from '../../lib/formatSceneNumber';
import type { MemoryItem } from '../../scenes/memory/machine';
import { transitionFor } from '../diagrams/animation/useFrames';
import type { SceneDrawProps } from './SceneView';

const ZONE_NAME = { input: 'input', output: 'output', aux: 'extra (auxiliary)' } as const;
const MAX_CELLS = 24;

export function MemoryScene({ state, params, beat, frames }: SceneDrawProps) {
  const items = params.items as MemoryItem[];
  const allocated = state.allocated as string[];
  const { setLine } = useCodeHighlight();
  const line = beat.do === 'alloc' ? items.find((it) => it.name === String((beat.args ?? {}).name))?.line : undefined;
  useEffect(() => {
    setLine(line ?? null);
  }, [line, setLine]);
  useEffect(() => () => setLine(null), [setLine]);
  const t = transitionFor(frames, { duration: 0.3 });
  return (
    <div className="mem">
      <p className="mem__dial" data-anchor="dial">
        N = <strong>{formatSceneNumber(state.n as number)}</strong> · 1 cell = 4 B
      </p>
      <div className="mem__zones">
        {(['input', 'output', 'aux'] as const).map((z) => (
          <section key={z} className={`mem__zone is-${z}`} data-anchor={z} aria-label={`${ZONE_NAME[z]}: ${String(state[z])} bytes`}>
            <p className="mem__zone-name">
              {ZONE_NAME[z]} <strong>{formatSceneNumber(state[z] as number)} B</strong>
            </p>
            {items
              .filter((it) => it.kind === z && allocated.includes(it.name))
              .map((it) => {
                const bytes = state[`bytes:${it.name}`] as number;
                const cells = Math.ceil(bytes / 4);
                return (
                  <div key={it.name} className="mem__item" data-anchor={`item:${it.name}`}>
                    <code>{it.decl}</code> <span className="mem__bytes">{formatSceneNumber(bytes)} B</span>
                    <div className="mem__cells" aria-hidden="true">
                      {Array.from({ length: Math.min(cells, MAX_CELLS) }, (_, k) => (
                        <motion.span key={k} className="mem__cell" initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={transitionFor(frames, { duration: 0.2, delay: Math.min(k * 0.02, 0.5) })} />
                      ))}
                      {cells > MAX_CELLS && <span className="mem__more">… {formatSceneNumber(cells - MAX_CELLS)} more cells</span>}
                    </div>
                  </div>
                );
              })}
          </section>
        ))}
      </div>
      <motion.p className="mem__total" data-anchor="total" key={String(state.total)} initial={{ opacity: 0.5 }} animate={{ opacity: 1 }} transition={t}>
        Extra (auxiliary): <strong>{formatSceneNumber(state.aux as number)} B</strong> → <strong>{String(state.auxBigO)}</strong> · everything: {formatSceneNumber(state.total as number)} B
      </motion.p>
    </div>
  );
}
