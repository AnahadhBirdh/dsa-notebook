// The Playground's Complexity card (docs/PAGES_V2_5.md section 1): Time and Space (the existing
// analyser), "Iterations it really ran" for N = 10, 100, 1000 (real counts, log-scale bars), one
// sentence on the growth, "Will it TLE?" for N = 10⁵ (the course's rule: more than 10⁸ iterations
// in 1 second → TLE), and ✦ Explain my code (the AI helper, About: Your code). The full analysis
// (reasons, measurements) stays one click away under "How we know".
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { iterationsText, secondsText } from '../../lib/space';
import { withCommas } from '../../playground/format';
import { at1e5 as estimateAt1e5, growthName } from '../../lib/measuredGrowth';
import type { AnalysisInfo } from '../../playground/protocol';
import { MathText } from '../lesson/MathText';
import { formatCx, type Cx } from '../../analysis/cx';
import { curveLabel, ratios } from '../../lib/measurePlan';
import { whyUnknown } from '../../playground/honest';

export interface Measure {
  code: string;
  param: string;
  counts: { n: number; count: number | null }[];
  /** Part 30: N is the size of this array / vector parameter (filled with random values). */
  sizeOf?: string;
  /** The check under "How we know": steps at N = 8, 16, …, 1024 and the time's curve they are divided by. */
  series?: { n: number; count: number | null }[];
  curve?: Cx;
}

interface Props {
  analysis: AnalysisInfo | null;
  /** The code that was analysed (for the reason when there is no verdict). */
  source?: string;
  failure: string | null;
  measuring: boolean;
  measure: Measure | null;
  onExplain: () => void;
  explainHref: string;
  details: ReactNode;
  /** "Looks wrong?" (after a run). */
  onReport?: () => void;
}

export function PgComplexity({ analysis, source = '', failure, measuring, measure, onExplain, explainHref, details, onReport }: Props) {
  const counts = measure?.counts.filter((c): c is { n: number; count: number } => c.count !== null) ?? [];
  const max = Math.max(1, ...counts.map((c) => c.count));
  const last = counts.find((c) => c.n === 1000);
  const prev = counts.find((c) => c.n === 100);
  // a growth sentence only from a complete measurement (every size ran) that agrees with a verdict
  const complete = Boolean(measure && measure.counts.length >= 3 && measure.counts.every((c) => c.count !== null));
  const ratio = complete && analysis?.time.cx && last && prev && prev.count > 0 ? last.count / prev.count : null;
  const unknownWhy = analysis && analysis.time.cx === null && analysis.time.status === 'unknown' ? whyUnknown(analysis, source) : null;
  // N = 10⁵ is two more ×10 steps after N = 1000 (added for a slow growth like log N, multiplied otherwise)
  const at1e5 = last && prev && ratio !== null ? estimateAt1e5(prev.count, last.count) : null;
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
        {unknownWhy && (
          <p className="pg2-cx__why">
            <MathText text={unknownWhy} />
          </p>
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
                ×10 in {measure.param} → about ×{ratio >= 10 ? withCommas(Math.round(ratio)) : ratio.toFixed(1)} in iterations: that is {growthName(prev?.count ?? 0, last?.count ?? 0)}.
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
            {measure?.series && measure.curve && <RatioCheck series={measure.series} curve={measure.curve} param={measure.param} />}
            {details}
          </details>
        )}
      </div>
      <footer className="v25-card__foot pg2-cx__foot">
        <button type="button" className="pg2-explain" onClick={onExplain}>
          ✦ Explain my code
        </button>
        <span className="pg2-cx__links">
          <Link to={explainHref} className="pg2-cx__page">
            Line by line →
          </Link>
          {onReport && (
            <button type="button" className="pg2-cx__report" onClick={onReport}>
              Looks wrong?
            </button>
          )}
        </span>
      </footer>
    </section>
  );
}

/** "steps ÷ (N·log₂N)" at N = 8 … 1024: a flat column is the running program agreeing with the curve. */
function RatioCheck({ series, curve, param }: { series: { n: number; count: number | null }[]; curve: Cx; param: string }) {
  const { rows, flat } = ratios(series, curve);
  if (rows.length < 3) return null;
  const label = curveLabel(curve);
  return (
    <div className="pg2-ratio">
      <p className="pg-output__label">
        Steps ÷ {label} as {param} doubles
      </p>
      <table className="pg-cx__table">
        <thead>
          <tr>
            <th scope="col">{param}</th>
            <th scope="col">steps</th>
            <th scope="col">÷ {label}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.n}>
              <td>{withCommas(r.n)}</td>
              <td>{withCommas(r.count)}</td>
              <td>{r.ratio.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="pg2-ratio__verdict">
        {flat ? `The ratio stays flat → the steps grow like ${label}: ${formatCx(curve)}.` : `The ratio doesn't settle yet at these sizes: this check alone can't confirm ${formatCx(curve)}.`}
      </p>
    </div>
  );
}

