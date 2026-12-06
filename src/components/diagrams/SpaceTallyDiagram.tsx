// `space-tally` (docs/LESSON_FORMAT.md): the memory of a function, variable by variable, like the
// Class 6 space pages. Red = input / output (not auxiliary), blue = auxiliary. One frame per item
// (its line lit in the code panel), then the auxiliary total (highest order term circled) and the
// total. Byte counts are computed from the formulas (src/lib/space.ts).

import { useEffect, useMemo } from 'react';
import { useProvideStatePanel, type StatePanelData } from '../../lib/statePanel';
import { useCodeHighlight } from '../../lib/codeHighlight';
import { evaluate, formatNumber } from '../../lib/mathExpr';
import { bytesText } from '../../lib/space';
import type { SpaceTallyDiagram as SpaceTallyData } from '../../types/lesson';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { useFrames } from './animation/useFrames';
import { useNarration } from './diagramContext';

/** Cubes drawn per row before "…" (UI v2.5 section 4.2). */
const MAX_CUBES = 40;

export function SpaceTallyDiagram({ diagram }: { diagram: SpaceTallyData }) {
  const { items, n } = diagram;
  const narration = useNarration(diagram);
  const count = items.length + 1 + (diagram.total ? 1 : 0);
  const frames = useFrames(count, diagram.animation);
  const shown = Math.min(frames.frame + 1, items.length);
  const current = frames.frame < items.length ? frames.frame : null;
  const showAux = frames.frame >= items.length;
  const showTotal = diagram.total !== undefined && frames.frame >= items.length + 1;
  const auxSoFar = items.slice(0, shown).filter((x) => x.kind === 'aux').reduce((s, x) => s + evaluate(x.bytes, n), 0);

  // the item's line in the code panel beside the animation (no Variables here)
  const { setLine, setVariables } = useCodeHighlight();
  const line = current !== null ? (items[current]?.line ?? null) : null;
  useEffect(() => {
    setLine(line);
    setVariables(null);
  }, [line, setLine, setVariables]);
  useEffect(() => () => setLine(null), [setLine]);


  const totalSoFar = items.slice(0, shown).reduce((s2, x) => s2 + evaluate(x.bytes, n), 0);
  // the Variables card on a space step: the memory tally so far (UI_V2_2 §5, Part 28 item 5)
  const sumOf = (kind: 'input' | 'output' | 'aux') => items.slice(0, shown).filter((x) => x.kind === kind).reduce((t, x) => t + evaluate(x.bytes, n), 0);
  const memIn = sumOf('input');
  const memOut = sumOf('output');
  const panel = useMemo<StatePanelData>(
    () => ({
      title: 'Memory',
      context: `N = ${formatNumber(n)}`,
      rows: [
        { key: 'input', label: 'input', value: `${formatNumber(memIn)} B` },
        { key: 'output', label: 'output', value: `${formatNumber(memOut)} B` },
        { key: 'aux', label: 'auxiliary', value: `${formatNumber(auxSoFar)} B`, current: true, pill: showAux ? { text: diagram.aux.bigO, tone: 'neutral' } : undefined },
        ...(showAux ? [{ key: 'formula', label: 'aux formula', value: diagram.aux.text }] : []),
        ...(showTotal && diagram.total ? [{ key: 'total', label: 'total', value: diagram.total.text }] : []),
      ],
    }),
    [n, memIn, memOut, auxSoFar, showAux, showTotal, diagram.aux.bigO, diagram.aux.text, diagram.total],
  );
  useProvideStatePanel(panel);
  const tiles = [
    { label: 'AUX BYTES', value: `${formatNumber(auxSoFar)} B`, note: showAux ? diagram.aux.text : undefined },
    { label: 'TOTAL', value: `${formatNumber(totalSoFar)} B`, note: showTotal && diagram.total ? diagram.total.text : undefined },
    { label: 'BIG O (AUX)', value: showAux ? diagram.aux.bigO : '—', tone: showAux ? ('good' as const) : undefined },
  ];
  // UI v2.5 (docs/UI_V2_5.md section 4.2): one row per declaration: the declaration in a label
  // column, its cubes in the middle (1 cube = 4 B, wrapping at the area's width, "…" after 40),
  // the bytes on the right. Labels never overlap cubes.
  return (
    <AnimatedDiagram frames={frames} narration={narration[frames.frame]} tiles={tiles}>
      <div className="srows" role="img" aria-label={`Memory at N = ${formatNumber(n)}: ${items.slice(0, shown).map((x) => `${x.decl} ${bytesText(x.bytes)} B`).join(', ')}`}>
        {/* every row is laid out from beat 1 (hidden until its beat), so the picture has its final
            size at once and never jumps (Part 28 item 5) */}
        {items.map((item, k) => {
          const cells = Math.max(1, Math.round(evaluate(item.bytes, n) / 4));
          return (
            <div key={k} className={`srow is-${item.kind === 'aux' ? 'blue' : 'red'}${k === current ? ' is-current' : ''}${k >= shown ? ' is-later' : ''}`} aria-hidden={k >= shown || undefined} {...(k === current ? { 'data-bubble-anchor': '' } : {})}>
              <code className="srow__decl">{item.decl}</code>
              <span className="srow__cubes" aria-hidden="true">
                {Array.from({ length: Math.min(cells, MAX_CUBES) }, (_, c) => (
                  <span key={c} className="srow__cube" />
                ))}
                {cells > MAX_CUBES && <span className="srow__more">…</span>}
              </span>
              <span className="srow__bytes">{bytesText(item.bytes)} B</span>
            </div>
          );
        })}
      </div>
    </AnimatedDiagram>
  );
}
