// The home page's 3D picture (docs/HOME_V3.md): three pages of one real lesson step, tilted in
// space: the mentor's notes, the code, and the loop running. Everything comes from the Class 1
// lesson file (steps cf-1, cf-2, cf-4), never retyped; the factors are computed with n % i.
// Reduced motion: no stepping, the last frame. If the steps are missing, nothing is drawn.
import { useEffect, useState } from 'react';
import { loadLessons } from '../../lib/loadLessons';
import { useCaveat } from '../../lib/fonts';
import type { Step } from '../../types/lesson';
import { factorFrames, HERO_CELLS as SHOWN, type FactorFrame as Frame } from '../../lib/heroFrames';

const LESSON = 'class-01';

function stepsOf(ids: string[]): (Step | undefined)[] {
  const lesson = loadLessons().lessons.find((l) => l.id === LESSON);
  const all = lesson?.sections.flatMap((s) => s.steps) ?? [];
  return ids.map((id) => all.find((s) => s.id === id));
}

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

export function HeroPages() {
  useCaveat();
  const [question, example, code] = stepsOf(['cf-1', 'cf-2', 'cf-4']);
  const n = example?.diagram.type === 'factor-scan' ? example.diagram.n : 0;
  const frames = n > 0 ? factorFrames(n) : [];
  const last = Math.max(0, frames.length - 1);
  const [k, setK] = useState(() => (reduced() ? last : 0));

  useEffect(() => {
    if (reduced() || frames.length === 0) return;
    // one i per beat, a longer rest on the last frame, then again from i = 1
    const t = setTimeout(() => setK((x) => (x >= last ? 0 : x + 1)), k >= last ? 3200 : 1100);
    return () => clearTimeout(t);
  }, [k, last, frames.length]);

  if (!question || !example || !code?.code || frames.length === 0) return null;
  const f = frames[Math.min(k, last)] as Frame;
  const lines = code.code.content.split('\n');
  const loopLine = lines.findIndex((l) => l.includes('for('));
  const ifLine = lines.findIndex((l) => l.includes('if(N%i==0)'));
  const incLine = lines.findIndex((l) => l.trim() === 'c++;');
  const shown = [1, loopLine, ifLine, incLine].filter((x) => x >= 0);
  const lit = f.factor ? incLine : ifLine;
  const seenUpTo = (x: number) => frames.slice(0, k + 1).some((fr) => fr.i === x && fr.factor);
  const cells = Array.from({ length: Math.min(SHOWN, n) }, (_, j) => j + 1);
  const notes = [question.notes[0], question.notes[1], example.notes[0]].filter((x): x is string => Boolean(x));

  return (
    <div className="home3-pages" role="img" aria-label={`A lesson step in three layers: the mentor's notes (Class 1, page ${question.source.page}), the code, and the loop counting the factors of ${n}.`}>
      <div className="home3-stack" aria-hidden="true">
        <div className="home3-pg is-code">
          <p className="home3-pg__label">{code.code.source}</p>
          <pre className="home3-code">
            {shown.map((li) => (
              <span key={li} className={li === lit ? 'is-lit' : undefined}>
                {(lines[li] ?? '').replace(/^ {4}/, '')}
                {'\n'}
              </span>
            ))}
          </pre>
        </div>
        <div className="home3-pg is-notes">
          <p className="home3-pg__label">Class 1 · page {question.source.page}</p>
          {notes.map((x) => (
            <p key={x} className="home3-note">
              {x}
            </p>
          ))}
        </div>
        <div className="home3-pg is-run">
          <div className="home3-run__top">
            <span className="home3-run__play">▶</span>
            <p className="home3-run__say">
              <b>i = {f.i}</b> · {n} % {f.i} = {n % f.i} → {f.factor ? `${f.i} is a factor` : 'not a factor'}
            </p>
            <span className="home3-run__count">c = {f.count}</span>
          </div>
          <div className="home3-run__cells">
            {cells.map((x) => (
              <span key={x} className={`home3-cell${seenUpTo(x) ? ' is-factor' : ''}${x === f.i ? ' is-now' : ''}`}>
                {x}
              </span>
            ))}
            {n > SHOWN && <span className={`home3-cell is-end${seenUpTo(n) ? ' is-factor' : ''}${f.i === n ? ' is-now' : ''}`}>… {n}</span>}
          </div>
          <p className="home3-run__key">Green = a factor found. The box with a ring is the loop&apos;s i.</p>
        </div>
      </div>
    </div>
  );
}
