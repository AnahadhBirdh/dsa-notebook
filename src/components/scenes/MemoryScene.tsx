// `memory` in the 3D kit (docs/UI_V2.md section 6): RAM as slabs of 4-byte cells, one per zone
// (input, output, extra / auxiliary). Each variable drops in as cubes (int = 1, long = 2, an array
// = N cells; at most 24 drawn per variable), input / output in red-tinted paper, extra in paper.
// An `alloc` with a `line` lights that line in the code panel. Values come from the state.
import { useEffect, useId, useMemo } from 'react';
import { useCodeHighlight } from '../../lib/codeHighlight';
import { formatSceneNumber } from '../../lib/formatSceneNumber';
import type { MemoryItem } from '../../scenes/memory/machine';
import { box, dropDelay, iso, slab } from '../../scenes/iso/iso';
import { Cube, IsoDefs, Slab } from './iso/IsoKit';
import type { SceneDrawProps } from './SceneView';

const ZONES = ['input', 'output', 'aux'] as const;
const ZONE_NAME = { input: 'input', output: 'output', aux: 'extra (auxiliary)' } as const;
const LEN = 12;
const ROWS = 2;
const MAX_CELLS = LEN * ROWS;
const ZONE_H = 118;

export function MemoryScene({ state, params, beat }: SceneDrawProps) {
  const id = useId().replace(/:/g, '');
  const items = params.items as MemoryItem[];
  const allocated = state.allocated as string[];
  const { setLine } = useCodeHighlight();
  const line = beat.do === 'alloc' ? items.find((it) => it.name === String((beat.args ?? {}).name))?.line : undefined;
  useEffect(() => {
    setLine(line ?? null);
  }, [line, setLine]);
  useEffect(() => () => setLine(null), [setLine]);

  // one slab per zone (12 × 2 cells), each with its own origin, stacked down the picture; the text
  // (zone, bytes, declarations) in a column on the left
  const geo = useMemo(
    () =>
      ZONES.map((_, z) => {
        const g = iso(300, 52 + z * ZONE_H, 0.75);
        return { slab: slab(g, 0, 0, LEN, ROWS, 10), cell: (k: number) => box(g, k % LEN, Math.floor(k / LEN)), top: 52 + z * ZONE_H };
      }),
    [],
  );

  return (
    <svg data-zone="main" className="iso-svg mem3" viewBox="0 0 520 436" role="img" aria-label={`Memory, N = ${formatSceneNumber(state.n as number)}: input ${String(state.input)} B, output ${String(state.output)} B, extra ${String(state.aux)} B (${String(state.auxBigO)})`}>
      <IsoDefs id={id} />
      <text data-zone="labels" className="iso-text is-dim" x={12} y={24} data-anchor="dial">
        N = {formatSceneNumber(state.n as number)} · 1 cube = 1 cell = 4 B
      </text>
      {ZONES.map((z, zi) => {
        const zg = geo[zi];
        if (!zg) return null;
        let next = 0;
        const zoneItems = items.filter((it) => it.kind === z && allocated.includes(it.name));
        return (
          <g key={z} className={`mem3__zone is-${z}`} data-anchor={z}>
            <Slab geo={zg.slab} id={id} />
            {zoneItems.map((it) => {
              const bytes = state[`bytes:${it.name}`] as number;
              const cells = Math.ceil(bytes / 4);
              const shown = Math.min(cells, MAX_CELLS, LEN - next);
              const start = next;
              next += shown;
              return (
                <g key={it.name} data-anchor={`item:${it.name}`}>
                  {Array.from({ length: shown }, (_, k) => (
                    <Cube key={k} geo={zg.cell(start + k)} id={id} tone={z === 'aux' ? 'paper' : 'bad'} dropDelay={dropDelay(k * 3)} className={z === 'aux' ? '' : 'is-tint'} />
                  ))}
                </g>
              );
            })}
            <text data-zone="labels" className="iso-label" x={12} y={zg.top + 6}>
              {ZONE_NAME[z].toUpperCase()}
            </text>
            <text className={`iso-value${z === 'aux' ? '' : ' is-bad'}`} x={12} y={zg.top + 24}>
              {formatSceneNumber(state[z] as number)} B
            </text>
            {/* the declarations in this zone, as in the code */}
            {zoneItems.map((it, k) => {
              const bytes = state[`bytes:${it.name}`] as number;
              const cells = Math.ceil(bytes / 4);
              return (
                <text key={it.name} className="iso-text is-mono mem3__decl" x={12} y={zg.top + 44 + k * 17}>
                  {it.decl} {formatSceneNumber(bytes)} B{cells > MAX_CELLS ? ` (+${formatSceneNumber(cells - MAX_CELLS)} cells)` : ''}
                </text>
              );
            })}
          </g>
        );
      })}
      <g data-anchor="total">
        <text data-zone="labels" className="iso-text" x={12} y={410}>
          Extra (auxiliary): <tspan className="iso-value">{formatSceneNumber(state.aux as number)} B</tspan> → <tspan className="iso-value">{String(state.auxBigO)}</tspan> · everything: {formatSceneNumber(state.total as number)} B
        </text>
      </g>
    </svg>
  );
}
