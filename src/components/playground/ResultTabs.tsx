// The playground's result tabs: Output and Iterations (docs/PLAYGROUND.md, "Running").
// Complexity is ComplexityPanel.tsx (docs/COMPLEXITY.md); Trace is TraceView.tsx.

import { withCommas } from '../../playground/format';
import type { RunInfo } from '../../playground/protocol';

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
          {result.error.compiler && <span className="pg-error__compiler"> ({result.error.compiler})</span>}
        </p>
      )}
      <p className="pg-output__label">Output</p>
      <pre className="pg-output__text" tabIndex={0}>
        {result.output === '' ? <span className="pg-muted">(nothing printed)</span> : result.output}
        {result.outputCut && <span className="pg-muted">{'\n'}… (output cut: too long)</span>}
      </pre>
      {result.entryCall && result.ok && (
        <p className="pg-return">
          {result.returnType === 'void' && result.returnValue === null ? (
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
                {loop.runs.slice(0, 10).map((r) => `${loop.outerVar ?? 'outer'} = ${r.outer}: ${r.count}`).join(' · ')}
                {loop.runCount > Math.min(10, loop.runs.length) && ` · … (${loop.runCount - Math.min(10, loop.runs.length)} more)`}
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
