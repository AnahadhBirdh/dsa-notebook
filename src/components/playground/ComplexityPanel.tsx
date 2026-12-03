// The playground's Complexity tab (docs/COMPLEXITY.md):
//   1. the correctness check against the notes' code ("✓ Same answers on 57 tests")
//   2. the verdict: time and auxiliary space, with the confidence wording
//   3. "What it should be": the step's targets (from the notes, with their page; ours labelled Extra)
//   4. why: the static analysis' reasoning lines; the space formula in bytes, like the notes
//   5. predicted times (10^8 iterations per second); the measurements, as a table and a log chart
//   6. "Report a wrong analysis": copies the code and the verdict for us

import { useState } from 'react';
import { cxEqual, cxLeq, evalCx, formatCx, parseCx, type Cx } from '../../analysis/cx';
import type { Sample } from '../../analysis/measure';
import { predictTimes } from '../../analysis/predict';
import { withCommas } from '../../playground/format';
import type { AnalysisInfo } from '../../playground/protocol';
import type { ComplexityTarget } from '../../types/lesson';
import { ExtraLabel } from '../lesson/ExtraBox';

export interface TargetInfo {
  classNumber: number;
  stepNumber: number;
  time: ComplexityTarget;
  space: ComplexityTarget;
}

interface ComplexityPanelProps {
  analysis: AnalysisInfo | null;
  failure: string | null;
  running: boolean;
  canAnalyze: boolean;
  targets: TargetInfo | null;
  /** The code that was analysed (for the report). */
  code: string;
  onAnalyze: () => void;
}

export function ComplexityPanel({ analysis, failure, running, canAnalyze, targets, code, onAnalyze }: ComplexityPanelProps) {
  return (
    <div className="pg-cx">
      <p className="pg-cx__how">
        Works out the <strong>time</strong> and <strong>space</strong> complexity two ways: by reading the code (with reasons), and by
        running it at growing sizes to check.
        {targets && " Then it compares your answers and speed with the notes' code."}
      </p>
      <button type="button" className="pg-btn" onClick={onAnalyze} disabled={running || !canAnalyze}>
        {running ? 'Analysing…' : 'Analyse time & space'}
      </button>
      {!canAnalyze && <p className="pg-empty">Write a function first (for example int fun(int N)).</p>}
      {failure && (
        <p className="pg-error" role="alert">
          {failure}
        </p>
      )}
      {analysis && <AnalysisView a={analysis} targets={targets} code={code} />}
    </div>
  );
}

export function AnalysisView({ a, targets, code }: { a: AnalysisInfo; targets: TargetInfo | null; code: string }) {
  const wrong = a.correctness?.kind === 'different';
  return (
    <div className="pg-cx__result" aria-live="polite">
      {(a.focus || a.mainNote) && (
        <div className="pg-focus">
          {a.focus && (
            <p className="pg-focus__line">
              Analysing <code>{a.focus}</code>
              {a.sizeText.length > 0 && <> · {a.sizeText.join(' · ')}</>}
            </p>
          )}
          {a.mainNote && <p className="pg-muted">{a.mainNote.replace(/`/g, '')}</p>}
        </div>
      )}
      {a.warnings.length > 0 && (
        <div className="pg-warnings" role="note">
          <p className="pg-output__label">Things to check</p>
          <ul>
            {a.warnings.map((w) => (
              <li key={w}>⚠ {w}</li>
            ))}
          </ul>
          {a.validUpTo !== null && <p className="pg-muted">The answer below holds only while every value fits: N ≤ {a.validUpTo}.</p>}
        </div>
      )}
      {a.correctness && <CorrectnessLine c={a.correctness} />}

      {a.error && (
        <p className="pg-error" role="alert">
          {a.error.message}
        </p>
      )}

      <dl className="pg-verdict">
        <div>
          <dt>Time</dt>
          <dd>
            <strong className={a.time.cx ? 'hl' : undefined}>{a.time.text}</strong> <span className="pg-muted">{a.time.detail}</span>
            {a.tleLine && <span className={`pg-tle is-${a.tleLine.endsWith('TLE') ? 'tle' : a.tleLine.endsWith('works') ? 'ok' : 'maybe'}`}>{a.tleLine}</span>}
          </dd>
        </div>
        <div>
          <dt>Space (extra)</dt>
          <dd>
            <strong className={a.space.cx ? 'hl' : undefined}>{a.space.text}</strong> <span className="pg-muted">{a.space.detail}</span>
            {a.space2 && (
              <span className="pg-space2">
                auxiliary <strong className="is-aux">{a.space2.auxText}</strong>
                {a.space2.totalText && (
                  <>
                    {' '}
                    · total <strong className="is-io">{a.space2.totalText}</strong>
                    {a.space2.totalBigO ? ` → ${a.space2.totalBigO}` : ''}
                  </>
                )}
              </span>
            )}
          </dd>
        </div>
      </dl>

      {targets && <TargetCard a={a} targets={targets} wrongAnswer={wrong} />}

      {a.others.length > 0 && (
        <div className="pg-others">
          <p className="pg-output__label">Other functions main calls</p>
          <ul>
            {a.others.map((o) => (
              <li key={o.name}>
                <code>{o.name}</code>: time <strong>{o.time}</strong> · space <strong>{o.space}</strong>
                {o.sizeText.length > 0 && <span className="pg-muted"> ({o.sizeText.join(' · ')})</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {(a.reasons.length > 0 || a.why) && (
        <div className="pg-why">
          <p className="pg-output__label">Why</p>
          <ul>
            {a.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
            {a.why && <li className="pg-muted">Not analysable from the code alone: {a.why}</li>}
          </ul>
        </div>
      )}

      {a.spaceFormula && (
        <p className="pg-space">
          <span className="pg-output__label">Extra space</span> {a.spaceFormula}
        </p>
      )}
      {a.space2 && a.space2.items.length > 0 && (
        <div className="pg-space-items">
          <p className="pg-output__label">Memory, like the notes (red = input / output, blue = auxiliary)</p>
          <ul>
            {a.space2.items.map((x, k) => (
              <li key={`${x.name}-${k}`} className={x.kind === 'aux' ? 'is-aux' : 'is-io'}>
                <code>{x.name}</code> {x.bytes} <span className="pg-space-items__kind">{x.kind === 'aux' ? 'auxiliary' : x.kind}</span>
              </li>
            ))}
          </ul>
          <p className="pg-space-items__sum">
            Auxiliary = <strong className="is-aux">{a.space2.auxText}</strong>
            {a.space2.totalText && (
              <>
                {' '}
                · Total = input + output + auxiliary = <strong className="is-io">{a.space2.totalText}</strong>
              </>
            )}
          </p>
        </div>
      )}

      {a.predictions.length > 0 && (
        <div>
          <p className="pg-output__label">Predicted time (10^8 iterations per second)</p>
          <ul className="pg-cx__predict">
            {a.predictions.map((p) => (
              <li key={p.label}>
                N = {p.label}: {p.text}
              </li>
            ))}
          </ul>
        </div>
      )}

      {a.params.map((p) => (
        <MeasurementView key={p.param} letter={p.letter} samples={p.samples} curve={a.time.cx} constant={p.time.constant} />
      ))}

      <ReportLink a={a} code={code} />
    </div>
  );
}

function CorrectnessLine({ c }: { c: NonNullable<AnalysisInfo['correctness']> }) {
  if (c.kind === 'same') return <p className="pg-correct is-ok">✓ Same answers as the notes' code on {c.tests} tests</p>;
  if (c.kind === 'skipped') return <p className="pg-correct pg-muted">Answers not compared: {c.reason}.</p>;
  const args = Object.entries(c.args)
    .map(([k, v]) => `${k} = ${v}`)
    .join(', ');
  return (
    <p className="pg-correct is-wrong" role="alert">
      ✗ Different answer for {args}: yours {c.yours}, expected {c.expected}
    </p>
  );
}

function targetCompare(yours: Cx | null, target: Cx | null): 'match' | 'better' | 'worse' | 'unknown' {
  if (!yours || !target) return 'unknown';
  if (cxEqual(yours, target)) return 'match';
  if (cxLeq(yours, target)) return 'better';
  if (cxLeq(target, yours)) return 'worse';
  return 'unknown';
}

function TargetLabel({ t, classNumber }: { t: ComplexityTarget; classNumber: number }) {
  if (t.source === 'notes') {
    return (
      <span className="pg-target__src">
        (from the notes, Class {classNumber} page {t.page}
        {t.basis ? `: ${t.basis}` : ''})
      </span>
    );
  }
  return (
    <span className="pg-target__src">
      <ExtraLabel />
      {t.basis ? ` ${t.basis}` : ''}
    </span>
  );
}

function TargetCard({ a, targets, wrongAnswer }: { a: AnalysisInfo; targets: TargetInfo; wrongAnswer: boolean }) {
  const tTime = parseCx(targets.time.value);
  const tSpace = parseCx(targets.space.value);
  // a target of INFINITE: the notes' code is meant never to end
  const neverEnds = targets.time.value === 'INFINITE';
  const time = neverEnds ? (a.time.status === 'infinite' ? 'match' : a.time.cx ? 'better' : 'unknown') : targetCompare(a.time.cx, tTime);
  const space = targetCompare(a.space.cx, tSpace);
  const yours18 = a.predictions.find((p) => p.label === '10^18');
  const target18 = tTime ? predictTimes(tTime).find((p) => p.label === '10^18') : undefined;
  return (
    <div className="pg-target">
      <p className="pg-output__label">What it should be</p>
      <p>
        <strong>Your code:</strong> Time <strong>{a.time.status === 'infinite' ? 'never ends' : a.time.cx ? formatCx(a.time.cx) : '?'}</strong> · Space{' '}
        <strong>{a.space.cx ? formatCx(a.space.cx) : '?'}</strong>
      </p>
      <p>
        <strong>Target for this problem:</strong> Time <strong>{neverEnds ? 'never ends (infinite loop)' : targets.time.value}</strong>{' '}
        <TargetLabel t={targets.time} classNumber={targets.classNumber} /> · Space <strong>{targets.space.value}</strong>{' '}
        <TargetLabel t={targets.space} classNumber={targets.classNumber} />
      </p>
      {wrongAnswer ? (
        <p className="pg-target__verdict is-bad">Fix the answer first: a fast wrong answer isn't a solution.</p>
      ) : (
        <>
          <p className={`pg-target__verdict${time === 'worse' ? ' is-bad' : time === 'unknown' ? '' : ' is-good'}`}>
            {time === 'match' && (neverEnds ? 'Same as the notes: it never ends ✓' : 'Matches the target ✓')}
            {time === 'better' && neverEnds && 'Your version finishes, unlike the notes\' code (which never ends).'}
            {time === 'better' && !neverEnds && 'Faster than the target 🎉 (the answers were checked against the notes\' code above)'}
            {time === 'worse' && 'Slower than the target ⚠️'}
            {time === 'unknown' && "Can't compare the time: the analysis isn't certain."}
            {space === 'worse' && ' · Uses more space than the target ⚠️'}
          </p>
          {time === 'worse' && yours18 && target18 && (
            <p>
              For N = 10^18: yours {yours18.text.replace(/^about /, '≈ ')}, target {target18.text.replace(/^about /, '≈ ')}.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function MeasurementView({ letter, samples, curve, constant }: { letter: string; samples: Sample[]; curve: Cx | null; constant: number }) {
  if (samples.length === 0) return null;
  return (
    <div className="pg-cx__data">
      <div>
        <p className="pg-output__label">Measured: {letter} grows</p>
        <ComplexityChart samples={samples} curve={curve} constant={constant} letter={letter} />
      </div>
      <table className="pg-cx__table">
        <thead>
          <tr>
            <th scope="col">{letter}</th>
            <th scope="col">work</th>
            <th scope="col">memory</th>
          </tr>
        </thead>
        <tbody>
          {/* long series: the first 3 and the last 6 sizes (the chart shows them all) */}
          {(samples.length > 10 ? [...samples.slice(0, 3), null, ...samples.slice(-6)] : samples).map((s) =>
            s === null ? (
              <tr key="gap">
                <td colSpan={3} className="pg-muted">
                  … {samples.length - 9} more sizes …
                </td>
              </tr>
            ) : (
              <tr key={s.n}>
                <td>{withCommas(s.n)}</td>
                <td>{withCommas(s.work)}</td>
                <td>{withCommas(s.bytes)} B</td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}

/** Work against N on log scales: the measured points and the verdict's curve through them. */
function ComplexityChart({ samples, curve, constant, letter }: { samples: Sample[]; curve: Cx | null; constant: number; letter: string }) {
  const W = 320;
  const H = 190;
  const pad = { l: 46, r: 12, t: 12, b: 30 };
  const xs = samples.map((s) => Math.log2(s.n));
  const ys = samples.map((s) => Math.log10(Math.max(1, s.work)));
  const c = Number.isFinite(constant) && constant > 0 ? constant : 1;
  const singleLetter = curve && curve.every((m) => Object.keys({ ...m.pow, ...m.log, ...m.exp }).every((v) => v === letter));
  const line =
    curve && singleLetter
      ? Array.from({ length: 40 }, (_, k) => {
          const lx = Math.min(...xs) + ((Math.max(...xs) - Math.min(...xs)) * k) / 39;
          return { lx, ly: Math.log10(Math.max(1, c * evalCx(curve, { [letter]: 2 ** lx }))) };
        })
      : [];
  const allY = [...ys, ...line.map((p) => p.ly)];
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs, x0 + 1);
  const y0 = Math.floor(Math.min(...allY));
  const y1 = Math.ceil(Math.max(...allY, y0 + 1));
  const X = (lx: number) => pad.l + ((lx - x0) / (x1 - x0)) * (W - pad.l - pad.r);
  const Y = (ly: number) => H - pad.b - ((ly - y0) / (y1 - y0)) * (H - pad.t - pad.b);
  const ticks = Array.from({ length: y1 - y0 + 1 }, (_, k) => y0 + k).filter((_, k, all) => all.length <= 7 || k % 2 === 0);
  return (
    <svg className="pg-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Work against ${letter} on log scales${curve ? `, with the ${formatCx(curve)} curve` : ''}`}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={Y(t)} y2={Y(t)} className="pg-chart__grid" />
          <text x={pad.l - 6} y={Y(t)} className="pg-chart__tick" textAnchor="end" dominantBaseline="middle">
            {t <= 3 ? withCommas(10 ** t) : `10^${t}`}
          </text>
        </g>
      ))}
      {samples.map((s, k) => (
        <text key={s.n} x={X(xs[k] as number)} y={H - 10} className="pg-chart__tick" textAnchor="middle">
          {k === 0 || k === samples.length - 1 || k % Math.ceil(samples.length / 5) === 0 ? (s.n >= 1e6 ? `2^${Math.round(Math.log2(s.n))}` : s.n) : ''}
        </text>
      ))}
      {line.length > 0 && <polyline className="pg-chart__curve" points={line.map((p) => `${X(p.lx)},${Y(p.ly)}`).join(' ')} />}
      {samples.map((s, k) => (
        <circle key={s.n} cx={X(xs[k] as number)} cy={Y(ys[k] as number)} r={3.5} className="pg-chart__dot" />
      ))}
      <text x={pad.l} y={H} className="pg-chart__axis">
        {letter} (log scale) →
      </text>
    </svg>
  );
}

function ReportLink({ a, code }: { a: AnalysisInfo; code: string }) {
  const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no');
  const report = [
    'DSA Notebook: complexity analyzer report',
    `Function: ${a.entry ?? '?'}`,
    `Time: ${a.time.text} (${a.time.detail})`,
    `Space: ${a.space.text} (${a.space.detail})`,
    ...a.reasons.map((r) => `  ${r}`),
    a.why ? `Not analysable: ${a.why}` : '',
    'What I expected instead: ',
    '',
    'Code:',
    code,
  ]
    .filter((l) => l !== '')
    .join('\n');
  return (
    <p className="pg-report">
      <button
        type="button"
        className="pg-linkbtn"
        onClick={() => {
          navigator.clipboard
            .writeText(report)
            .then(() => setCopied('yes'))
            .catch(() => setCopied('failed'));
        }}
      >
        Report a wrong analysis
      </button>{' '}
      {copied === 'yes' && <span className="pg-muted">Copied: your code and the verdict. Send it to the course team.</span>}
      {copied === 'failed' && <span className="pg-muted">Copying didn't work in this browser.</span>}
    </p>
  );
}
