// `tle-check` (docs/LESSON_FORMAT.md): "Will it TLE?" Iterations of several complexities at one N,
// against the notes' rule (10⁸ iterations per second, 1 second limit). One row per frame, with a
// verdict chip; `interactive` adds an N picker (10¹ … 10¹⁸) in the Extra style.

import { useId, useState } from 'react';
import { iterationsText, tleRows, type Verdict } from '../../lib/space';
import type { TleCheckDiagram as TleCheckData } from '../../types/lesson';
import { ExtraLabel } from '../lesson/ExtraBox';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { useFrames } from './animation/useFrames';
import { useNarration } from './diagramContext';
import { IsoTray } from '../scenes/IsoTray';

const TONE: Record<Verdict, string> = { works: 'is-ok', 'might fail or pass': 'is-maybe', TLE: 'is-tle' };

export function TleCheckDiagram({ diagram }: { diagram: TleCheckData }) {
  const narration = useNarration(diagram);
  const frames = useFrames(diagram.exprs.length, diagram.animation);
  const [power, setPower] = useState<number | null>(null);
  const trying = diagram.interactive === true && frames.isLast && power !== null;
  const n = trying ? 10 ** (power as number) : diagram.n;
  const rows = tleRows(diagram, n);
  const id = useId();
  const start = Math.round(Math.log10(diagram.n));

  // UI v2.4/2.5: the current algorithm's iterations in the 1-second tray (Extra: the N slider)
  const cur = rows[Math.min(frames.frame, rows.length - 1)];
  const tiles = cur
    ? [
        { label: 'ITERATIONS', value: cur.text, note: cur.label },
        { label: 'TIME', value: cur.time },
        { label: 'VERDICT', value: cur.verdict, tone: cur.verdict === 'TLE' ? ('bad' as const) : cur.verdict === 'works' ? ('good' as const) : undefined },
      ]
    : [];
  return (
    <AnimatedDiagram frames={frames} narration={narration[frames.frame]} tiles={tiles}>
      {cur && <IsoTray iterations={cur.iterations} label={`${cur.label} with N = ${iterationsText(n)}: ${cur.text} iterations, ${cur.verdict}`} />}
      {diagram.interactive && frames.isLast && (
        <div className="extra-box tle__try">
          <ExtraLabel title="Try it" />
          <label htmlFor={id}>
            N = <strong>{iterationsText(n)}</strong>
          </label>
          <input id={id} type="range" min={1} max={18} value={power ?? start} onChange={(e) => setPower(Number(e.target.value))} aria-valuetext={`N = 10 to the power ${power ?? start}`} />
          <p className="extra-box__line" aria-live="polite">
            {rows.map((r) => (
              <span key={r.label} className={`tle__chip ${TONE[r.verdict]}`}>
                {r.label}: {r.verdict}
              </span>
            ))}
          </p>
        </div>
      )}
    </AnimatedDiagram>
  );
}
