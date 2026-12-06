// `tle-check` (docs/LESSON_FORMAT.md): "Will it TLE?" Iterations of several complexities at one N,
// against the notes' rule (10⁸ iterations per second, 1 second limit). One row per frame, with a
// verdict chip; `interactive` adds an N picker (10¹ … 10¹⁸) in the Extra style.

import { motion } from 'motion/react';
import { useId, useState } from 'react';
import { iterationsText, tleRows, tleSay, type Verdict } from '../../lib/space';
import type { TleCheckDiagram as TleCheckData } from '../../types/lesson';
import { ExtraLabel } from '../lesson/ExtraBox';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { transitionFor, useFrames } from './animation/useFrames';
import { useNarration } from './diagramContext';
import { IsoTray } from '../scenes/IsoTray';
import { useSceneTable } from './animation/useSceneTable';

const TONE: Record<Verdict, string> = { works: 'is-ok', 'might fail or pass': 'is-maybe', TLE: 'is-tle' };

export function TleCheckDiagram({ diagram }: { diagram: TleCheckData }) {
  const narration = useNarration(diagram);
  const frames = useFrames(diagram.exprs.length, diagram.animation);
  const [power, setPower] = useState<number | null>(null);
  const trying = diagram.interactive === true && frames.isLast && power !== null;
  const n = trying ? 10 ** (power as number) : diagram.n;
  const rows = tleRows(diagram, n);
  const shown = trying ? rows.length : frames.frame + 1;
  const id = useId();
  const t = transitionFor(frames, { duration: 0.3, ease: 'easeOut' });
  const start = Math.round(Math.log10(diagram.n));

  // UI v2.4: the current algorithm's iterations in the 1-second tray; the table stays under Table
  const { table, switcher } = useSceneTable(true);
  const cur = rows[Math.min(frames.frame, rows.length - 1)];
  const tiles = cur
    ? [
        { label: 'ITERATIONS', value: cur.text, note: cur.label },
        { label: 'TIME', value: cur.time },
        { label: 'VERDICT', value: cur.verdict, tone: cur.verdict === 'TLE' ? ('bad' as const) : cur.verdict === 'works' ? ('good' as const) : undefined },
      ]
    : [];
  if (!table && cur)
    return (
      <AnimatedDiagram frames={frames} narration={narration[frames.frame]} tiles={tiles}>
        {switcher}
        <IsoTray iterations={cur.iterations} label={`${cur.label} with N = ${iterationsText(n)}: ${cur.text} iterations, ${cur.verdict}`} />
      </AnimatedDiagram>
    );
  return (
    <AnimatedDiagram frames={frames} narration={narration[frames.frame]}>
      {switcher}
      <div className="tle">
        <p className="tle__head">
          N = <strong>{iterationsText(n)}</strong> · 10⁸ iterations ≈ 1 sec · time limit 1 sec
        </p>
        <table className="tle__table">
          <thead>
            <tr>
              <th scope="col">Complexity</th>
              <th scope="col">Iterations</th>
              <th scope="col">Time</th>
              <th scope="col">Verdict</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((r, k) => (
              <motion.tr key={r.label} className={!trying && k === frames.frame ? 'is-current' : undefined} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={t}>
                <th scope="row">{r.label}</th>
                <td>{r.text}</td>
                <td>{r.time}</td>
                <td>
                  <span className={`tle__chip ${TONE[r.verdict]}`}>{r.verdict}</span>
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
        <p className="tle__band">
          <ExtraLabel title="Bands" /> works &lt; 5 × 10⁷ · might fail or pass 5 × 10⁷ … 10⁸ · TLE &gt; 10⁸ iterations
        </p>
        {diagram.interactive && frames.isLast && (
          <div className="extra-box tle__try">
            <ExtraLabel title="Try it" />
            <label htmlFor={id}>
              N = <strong>{iterationsText(n)}</strong>
            </label>
            <input id={id} type="range" min={1} max={18} value={power ?? start} onChange={(e) => setPower(Number(e.target.value))} aria-valuetext={`N = 10 to the power ${power ?? start}`} />
            <p className="extra-box__line" aria-live="polite">
              {rows.map((r) => tleSay(r, n).replace(/\*\*/g, '')).join(' ')}
            </p>
          </div>
        )}
      </div>
    </AnimatedDiagram>
  );
}
