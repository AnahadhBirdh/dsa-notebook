// `space-tally` (docs/LESSON_FORMAT.md): the memory of a function, variable by variable, like the
// Class 6 space pages. Red = input / output (not auxiliary), blue = auxiliary. One frame per item
// (its line lit in the code panel), then the auxiliary total (highest order term circled) and the
// total. Byte counts are computed from the formulas (src/lib/space.ts).

import { motion } from 'motion/react';
import { useEffect } from 'react';
import { useCodeHighlight } from '../../lib/codeHighlight';
import { evaluate, formatNumber } from '../../lib/mathExpr';
import { bytesText, grows } from '../../lib/space';
import type { SpaceTallyDiagram as SpaceTallyData } from '../../types/lesson';
import { MathText } from '../lesson/MathText';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { transitionFor, useFrames } from './animation/useFrames';
import { useNarration } from './diagramContext';
import { IsoCells } from '../scenes/IsoCells';
import { useSceneTable } from './animation/useSceneTable';

const MAX_CELLS = 40;

/** The term of "8N² + 4N + 16 B" that grows fastest (circled, like the notes). */
function splitTerms(text: string): { terms: string[]; top: number } {
  const terms = text.replace(/\s*B$/, '').split(/\s+\+\s+/);
  const order = (t: string) => (/[²³]|\^/.test(t) ? 2 : /N/.test(t) ? 1 : 0);
  let top = 0;
  terms.forEach((t, k) => {
    if (order(t) > order(terms[top] ?? '')) top = k;
  });
  return { terms, top };
}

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

  const t = transitionFor(frames, { duration: 0.35, ease: 'easeOut' });
  const aux = splitTerms(diagram.aux.text);

  // UI v2.4: memory cells in 3D (1 cube = 4 B); the list with the formulas stays under Table
  const { table, switcher } = useSceneTable(true);
  const totalSoFar = items.slice(0, shown).reduce((s2, x) => s2 + evaluate(x.bytes, n), 0);
  const tiles = [
    { label: 'AUX BYTES', value: `${formatNumber(auxSoFar)} B`, note: showAux ? diagram.aux.text : undefined },
    { label: 'TOTAL', value: `${formatNumber(totalSoFar)} B`, note: showTotal && diagram.total ? diagram.total.text : undefined },
    { label: 'BIG O (AUX)', value: showAux ? diagram.aux.bigO : '—', tone: showAux ? ('good' as const) : undefined },
  ];
  if (!table)
    return (
      <AnimatedDiagram frames={frames} narration={narration[frames.frame]} tiles={tiles}>
        {switcher}
        <IsoCells
          label={`Memory at N = ${formatNumber(n)}: ${items.slice(0, shown).map((x) => x.decl).join(', ')}`}
          rows={items.slice(0, shown).map((item, k) => {
            const bytes = evaluate(item.bytes, n);
            return { label: item.decl, cells: Math.max(1, Math.round(bytes / 4)), kind: item.kind, bytes: `${bytesText(item.bytes)} B`, current: k === current };
          })}
        />
        <p className="stally__key">
          <span className="stally__swatch is-red" aria-hidden="true" /> <span>input / output</span>{' '}
          <span className="stally__swatch is-blue" aria-hidden="true" /> <span>auxiliary (extra) · 1 cube = 4 B</span>
        </p>
      </AnimatedDiagram>
    );
  return (
    <AnimatedDiagram frames={frames} narration={narration[frames.frame]}>
      {switcher}
      <div className="stally">
        <ol className="stally__rows">
          {items.slice(0, shown).map((item, k) => {
            const bytes = evaluate(item.bytes, n);
            const cells = Math.max(1, Math.round(bytes / 4));
            const red = item.kind !== 'aux';
            return (
              <motion.li
                key={k}
                className={`stally__row is-${red ? 'red' : 'blue'}${k === current ? ' is-current' : ''}`}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={t}
              >
                <code className="stally__decl">{item.decl}</code>
                <span className="stally__kind">{item.kind === 'aux' ? 'auxiliary' : item.kind}</span>
                <span className="stally__cells" aria-hidden="true">
                  {Array.from({ length: Math.min(cells, MAX_CELLS) }, (_, c) => (
                    <span key={c} className="stally__cell" />
                  ))}
                  {cells > MAX_CELLS && <span className="stally__more">…</span>}
                </span>
                <span className="stally__bytes">
                  {bytesText(item.bytes)} B{grows(item.bytes) ? ` = ${formatNumber(bytes)} B at N = ${formatNumber(n)}` : ''}
                </span>
              </motion.li>
            );
          })}
        </ol>
        <p className="stally__running">
          Auxiliary so far: <strong>{formatNumber(auxSoFar)} B</strong> <span className="stally__at">(N = {formatNumber(n)})</span>
        </p>
        {showAux && (
          <motion.p className="stally__total is-blue" data-bubble-anchor="" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t}>
            <span>Auxiliary =</span>{' '}
            {aux.terms.map((term, k) => (
              <span key={k}>
                {k > 0 && ' + '}
                <span className={k === aux.top ? 'stally__circled' : undefined}>
                  <MathText text={term} />
                </span>
              </span>
            ))}{' '}
            B → <strong>{diagram.aux.bigO}</strong>
          </motion.p>
        )}
        {showTotal && diagram.total && (
          <motion.p className="stally__total is-red" data-bubble-anchor="" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t}>
            Total = <MathText text={diagram.total.text} /> → <strong>{diagram.total.bigO}</strong>
          </motion.p>
        )}
        <p className="stally__key">
          <span className="stally__swatch is-red" aria-hidden="true" /> <span>input / output</span>{' '}
          <span className="stally__swatch is-blue" aria-hidden="true" /> <span>auxiliary (extra) · 1 cell = 4 B</span>
        </p>
      </div>
    </AnimatedDiagram>
  );
}
