// The playground's result tabs: Output, Iterations, Complexity (docs/PLAYGROUND.md, "Running").
// The Trace tab is TraceView.tsx.

import { CANDIDATES, NOTE, type Sample } from '../../playground/complexity';
import { withCommas } from '../../playground/format';
import type { EstimateInfo, RunInfo } from '../../playground/protocol';

export function OutputTab({ result, failure }: { result: RunInfo | null; failure: string | null }) {
  if (failure) return <p className="pg-error" role="alert">{failure}</p>;
  if (!result) return <p className="pg-empty">Press <strong>Run</strong> to see what your code prints.</p>;
  return (
    <div className="pg-output">
      {result.warnings.map((w) => (
        <p key={w} className="pg-warning" role="note">
          ⚠ {w}
        </p>
      ))}
      {result.error && (
        <p className="pg-error" role="alert">
          {result.error.message}
        </p>
      )}
      <p className="pg-output__label">Output</p>
      <pre className="pg-output__text" tabIndex={0}>
        {result.output === '' ? <span className="pg-muted">(nothing printed)</span> : result.output}
        {result.outputCut && <span className="pg-muted">{'\n'}… (output cut: too long)</span>}
      </pre>
      {result.entryCall && result.ok && (
        <p className="pg-return">
          {result.returnType === 'void' ? (
            <>
              <code>{result.entryCall}</code> finished (it is void, so it returns nothing).
            </>
          ) : (
            <>
              <code>{result.entryCall}</code> returned <strong>{result.returnValue}</strong>
            </>
          )}
        </p>
      )}
    </div>
  );
}

export function IterationsTab({ result }: { result: RunInfo | null }) {
  if (!result) return <p className="pg-empty">Press <strong>Run</strong> first: then every loop shows how many times its body ran.</p>;
  if (result.loops.length === 0) return <p className="pg-empty">This code has no loops.</p>;
  const loopRuns = result.loops.reduce((a, l) => a + l.total, 0);
  return (
    <div className="pg-iter">
      <ul className="pg-iter__list">
        {result.loops.map((loop) => (
          <li key={`${loop.line}-${loop.header}`} className={loop.parentLine !== null ? 'is-inner' : undefined}>
            <span className="pg-iter__where">Line {loop.line}</span> <code>{loop.header}</code>: <strong>{withCommas(loop.total)}</strong>{' '}
            {loop.total === 1 ? 'time' : 'times'}
            {loop.parentLine !== null && loop.runs.length > 0 && (
              <p className="pg-iter__runs">
                For each {loop.outerVar ?? 'outer'} value (line {loop.parentLine}):{' '}
                {loop.runs.map((r) => `${loop.outerVar ?? 'outer'} = ${r.outer}: ${r.count}`).join(' · ')}
                {loop.runCount > loop.runs.length && ` · … (${loop.runCount - loop.runs.length} more)`}
              </p>
            )}
          </li>
        ))}
      </ul>
      <p className="pg-iter__total">
        Total: <strong>{withCommas(loopRuns)}</strong> loop-body runs + <strong>{withCommas(result.calls)}</strong>{' '}
        {result.calls === 1 ? 'call' : 'calls'} = <strong>{withCommas(result.work)}</strong> steps of work
        {result.error?.kind === 'runaway' && ' (stopped early)'}.
      </p>
    </div>
  );
}

interface ComplexityTabProps {
  estimate: EstimateInfo | null;
  failure: string | null;
  running: boolean;
  growing: string | null;
  onEstimate: () => void;
}

export function ComplexityTab({ estimate, failure, running, growing, onEstimate }: ComplexityTabProps) {
  return (
    <div className="pg-cx">
      <p className="pg-cx__how">
        {growing ? (
          <>
            Runs your function again and again while <code>{growing}</code> doubles (8, 16, 32, …), counts the work each time,
            and finds the curve that fits.
          </>
        ) : (
          'The function needs a whole-number parameter (like int N) to estimate its complexity.'
        )}
      </p>
      <button type="button" className="pg-btn" onClick={onEstimate} disabled={running || !growing}>
        {running ? 'Measuring…' : 'Estimate complexity'}
      </button>
      {failure && (
        <p className="pg-error" role="alert">
          {failure}
        </p>
      )}
      {estimate && <EstimateView estimate={estimate} />}
    </div>
  );
}

function EstimateView({ estimate }: { estimate: EstimateInfo }) {
  return (
    <div className="pg-cx__result" aria-live="polite">
      {estimate.kind === 'ok' ? (
        <p className="pg-cx__verdict">
          <strong className="hl">≈ {estimate.best.name}</strong>: when N doubles, the work grows about {estimate.growth}.{' '}
          <em className="pg-muted">({NOTE})</em>
        </p>
      ) : estimate.kind === 'error' ? (
        <p className="pg-error" role="alert">
          {estimate.verdict}
        </p>
      ) : (
        <p className="pg-cx__verdict">
          <strong>{estimate.verdict}</strong>
        </p>
      )}
      {estimate.kind === 'ok' && (
        <ul className="pg-cx__predict">
          {estimate.predictions.map((p) => (
            <li key={p.n}>
              {p.text} <span className="pg-muted">(at 10^8 iterations per second)</span>
            </li>
          ))}
        </ul>
      )}
      {estimate.samples.length > 0 && (
        <div className="pg-cx__data">
          <ComplexityChart samples={estimate.samples} best={estimate.kind === 'ok' ? estimate.best : null} />
          <table className="pg-cx__table">
            <thead>
              <tr>
                <th scope="col">N</th>
                <th scope="col">work</th>
              </tr>
            </thead>
            <tbody>
              {estimate.samples.map((s) => (
                <tr key={s.n}>
                  <td>{withCommas(s.n)}</td>
                  <td>{withCommas(s.work)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Work against N on log scales: the measured points and the chosen curve through them. */
function ComplexityChart({ samples, best }: { samples: Sample[]; best: { name: string; constant: number } | null }) {
  const W = 320;
  const H = 190;
  const pad = { l: 46, r: 12, t: 12, b: 30 };
  const xs = samples.map((s) => Math.log2(s.n));
  const ys = samples.map((s) => Math.log10(Math.max(1, s.work)));
  const candidate = best ? CANDIDATES.find((c) => c.name === best.name) : undefined;
  const curve = candidate && best
    ? Array.from({ length: 40 }, (_, k) => {
        const lx = Math.min(...xs) + ((Math.max(...xs) - Math.min(...xs)) * k) / 39;
        return { lx, ly: Math.log10(Math.max(1, best.constant * candidate.f(2 ** lx))) };
      })
    : [];
  const allY = [...ys, ...curve.map((p) => p.ly)];
  const [x0, x1] = [Math.min(...xs), Math.max(...xs, Math.min(...xs) + 1)];
  const [y0, y1] = [Math.floor(Math.min(...allY)), Math.ceil(Math.max(...allY, Math.min(...allY) + 1))];
  const X = (lx: number) => pad.l + ((lx - x0) / (x1 - x0)) * (W - pad.l - pad.r);
  const Y = (ly: number) => H - pad.b - ((ly - y0) / (y1 - y0)) * (H - pad.t - pad.b);
  const yTicks = Array.from({ length: y1 - y0 + 1 }, (_, k) => y0 + k);
  return (
    <svg className="pg-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Work against N on log scales${best ? `, with the ${best.name} curve` : ''}`}>
      {yTicks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={Y(t)} y2={Y(t)} className="pg-chart__grid" />
          <text x={pad.l - 6} y={Y(t)} className="pg-chart__tick" textAnchor="end" dominantBaseline="middle">
            {t <= 3 ? withCommas(10 ** t) : `10^${t}`}
          </text>
        </g>
      ))}
      {samples.map((s, k) => (
        <text key={s.n} x={X(xs[k] as number)} y={H - 10} className="pg-chart__tick" textAnchor="middle">
          {k === 0 || k === samples.length - 1 || k % Math.ceil(samples.length / 5) === 0 ? (s.n >= 1e6 ? `2^${Math.log2(s.n)}` : s.n) : ''}
        </text>
      ))}
      {curve.length > 0 && (
        <polyline className="pg-chart__curve" points={curve.map((p) => `${X(p.lx)},${Y(p.ly)}`).join(' ')} />
      )}
      {samples.map((s, k) => (
        <circle key={s.n} cx={X(xs[k] as number)} cy={Y(ys[k] as number)} r={3.5} className="pg-chart__dot" />
      ))}
      <text x={pad.l} y={H - 0} className="pg-chart__axis">N (doubling) →</text>
    </svg>
  );
}
