// The Playground's Complexity card (docs/PAGES_V2_5.md section 1): Time and Space (the existing
// analyser), "Iterations it really ran" for N = 10, 100, 1000 (real counts, log-scale bars), one
// sentence on the growth, "Will it TLE?" for N = 10⁵ (the course's rule: more than 10⁸ iterations
// in 1 second → TLE), and ✦ Explain my code (the AI helper, About: Your code). The full analysis
// (reasons, measurements) stays one click away under "How we know".
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { iterationsText, secondsText } from '../../lib/space';
import { withCommas } from '../../playground/format';
import type { AnalysisInfo } from '../../playground/protocol';
import { MathText } from '../lesson/MathText';

export interface Measure {
  code: string;
  param: string;
  counts: { n: number; count: number | null }[];
  /** Part 30: N is the size of this array / vector parameter (filled with random values). */
  sizeOf?: string;
}

interface Props {
  analysis: AnalysisInfo | null;
  failure: string | null;
  measuring: boolean;
  measure: Measure | null;
  onExplain: () => void;
  explainHref: string;
  details: ReactNode;
}

/** "×10 in N → about ×100": what that growth is called. */
function growthName(ratio: number): string | null {
  if (ratio < 1.6) return 'constant: O(1)';
  if (ratio < 9) return 'slower than N: about log N';
  if (ratio < 11.5) return 'N';
  if (ratio < 20) return 'N log N';
  if (ratio < 160) return 'N²';
  if (ratio < 1600) return 'N³';
  return 'faster than N³';
}

export function PgComplexity({ analysis, failure, measuring, measure, onExplain, explainHref, details }: Props) {
  const counts = measure?.counts.filter((c): c is { n: number; count: number } => c.count !== null) ?? [];
  const max = Math.max(1, ...counts.map((c) => c.count));
  const last = counts.find((c) => c.n === 1000);
  const prev = counts.find((c) => c.n === 100);
  const ratio = last && prev && prev.count > 0 ? last.count / prev.count : null;
  // N = 10⁵ is two more ×10 steps after N = 1000
  const at1e5 = last && ratio !== null ? last.count * ratio * ratio : null;
  const tle = at1e5 !== null && at1e5 > 1e8;
  return (
    <section className="v25-card pg2-cx" aria-label="Complexity">
      <header className="v25-card__head">
        <span className="v25-card__title">COMPLEXITY</span>
        <span className="v25-card__meta">{measuring ? 'measuring…' : ''}</span>
      </header>
      <div className="v25-card__body pg2-cx__body">
        {!analysis && !failure && !measuring && <p className="v25-vars__empty">Run the code: its time and space show here.</p>}
        {failure && (
          <p className="pg-error" role="alert">
            {failure}
          </p>
        )}
        {analysis && (
          <div className="pg2-cx__chips">
            <p className="pg2-cx__chip">
              <span>Time</span>
              <strong>
                <MathText text={analysis.time.text} />
              </strong>
            </p>
            <p className="pg2-cx__chip">
              <span>Space</span>
              <strong>
                <MathText text={analysis.space.text} />
              </strong>
            </p>
          </div>
        )}
        {measure && (
          <div className="pg2-bars" aria-label="Iterations it really ran">
            <p className="pg2-bars__title">Iterations it really ran</p>
            {measure.sizeOf && (
              <p className="pg2-bars__note">
                N = the size of <code>{measure.sizeOf}</code> (random values)
              </p>
            )}
            {measure.counts.map((c) => (
              <p key={c.n} className="pg2-bar">
                <span className="pg2-bar__n">
                  {measure.param}={withCommas(c.n)}
                </span>
                <span className="pg2-bar__track">
                  {c.count !== null && (
                    <span className="pg2-bar__fill" style={{ width: `${Math.max(8, (Math.log10(c.count + 1) / Math.log10(max + 1)) * 100)}%` }}>
                      {withCommas(c.count)}
                    </span>
                  )}
                </span>
              </p>
            ))}
            {ratio !== null && (
              <p className="pg2-cx__growth">
                ×10 in {measure.param} → about ×{ratio >= 10 ? withCommas(Math.round(ratio)) : ratio.toFixed(1)} in iterations: that is {growthName(ratio)}.
              </p>
            )}
          </div>
        )}
        {at1e5 !== null && (
          <p className={`pg2-tle${tle ? ' is-bad' : ' is-good'}`}>
            <strong>Will it TLE?</strong> {measure?.param ?? 'N'} = 10⁵ → about <MathText text={iterationsText(at1e5)} /> iterations ≈{' '}
            {secondsText(at1e5)} s → <strong>{tle ? 'TLE' : 'fits'}</strong> (limit 10⁸ / s).
          </p>
        )}
        {details && (
          <details className="pg2-cx__details">
            <summary>How we know (reasons and measurements)</summary>
            {details}
          </details>
        )}
      </div>
      <footer className="v25-card__foot pg2-cx__foot">
        <button type="button" className="pg2-explain" onClick={onExplain}>
          ✦ Explain my code
        </button>
        <Link to={explainHref} className="pg2-cx__page">
          Line by line →
        </Link>
      </footer>
    </section>
  );
}
