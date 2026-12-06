// `growth-chart` (docs/LESSON_FORMAT.md): iteration counts against N, computed from the formulas
// (src/lib/growth.ts). Frames: one per curve (drawn left → right), one per crossing, one per probe,
// then the regions. Variants are tabs; switching tab restarts the animation. `interactive` adds an
// N slider in the Extra style after the animation.

import { motion } from 'motion/react';
import { useId, useMemo, useState } from 'react';
import { axisFraction, axisPoints, chartRange, colorOf, crossText, growthFrames, ticks, shortNumber, variantFunctions, type ChartFrame } from '../../lib/growth';
import { evaluate, formatNumber, pretty } from '../../lib/mathExpr';
import type { GrowthChartDiagram as GrowthChartData, GrowthFunction } from '../../types/lesson';
import { ExtraLabel } from '../lesson/ExtraBox';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { transitionFor, useFrames } from './animation/useFrames';
import { useNarration } from './diagramContext';
import { useElementWidth } from './useElementWidth';

const INK: Record<string, string> = { green: 'var(--ink-green)', red: 'var(--ink-red)', blue: 'var(--ink-blue)', purple: 'var(--ink-purple)' };
/** Color is never the only signal: the 2nd and 3rd curves are dashed / dotted, and labelled. */
const DASH = [undefined, '9 5', '2 4'];

/** About how wide a chart label is (12px text). */
const labelW = (text: string) => text.length * 7;

export function GrowthChartDiagram({ diagram }: { diagram: GrowthChartData }) {
  const [variant, setVariant] = useState(0);
  const tabsId = useId();
  const variants = diagram.variants;
  return (
    <div className="gc">
      {variants && (
        <div className="gc-tabs" role="tablist" aria-label="Versions of the chart">
          {variants.map((v, k) => (
            <button
              key={k}
              type="button"
              role="tab"
              id={`${tabsId}-tab-${k}`}
              aria-selected={k === variant}
              aria-controls={`${tabsId}-panel`}
              className={`gc-tab${k === variant ? ' is-active' : ''}`}
              onClick={() => setVariant(k)}
            >
              {v.name}
            </button>
          ))}
        </div>
      )}
      <div id={`${tabsId}-panel`} role={variants ? 'tabpanel' : undefined} aria-labelledby={variants ? `${tabsId}-tab-${variant}` : undefined}>
        <GrowthChartView key={variant} diagram={diagram} variant={variant} />
      </div>
    </div>
  );
}

function GrowthChartView({ diagram, variant }: { diagram: GrowthChartData; variant: number }) {
  const fs = variantFunctions(diagram, variant);
  const plan = useMemo(() => growthFrames(diagram, variant), [diagram, variant]);
  const range = useMemo(() => chartRange(diagram, fs), [diagram, fs]);
  const lessonNarration = useNarration(diagram);
  // Tab 1's narration comes from the lesson (override + intro); other tabs are computed.
  const narration = variant === 0 ? lessonNarration : plan.map((f) => f.say);
  const frames = useFrames(plan.length, diagram.animation, { resetKey: `variant-${variant}` });
  const current = plan[frames.frame];
  const [tryN, setTryN] = useState<number | null>(null);
  const note = diagram.variants?.[variant]?.note;

  const [ref, width] = useElementWidth<HTMLDivElement>();
  const W = Math.min(720, Math.max(300, width ?? 600));
  const H = Math.round(Math.min(380, Math.max(240, W * 0.62)));
  const narrow = W < 460;
  const pad = { l: narrow ? 44 : 60, r: narrow ? 14 : 22, t: 18, b: 40 };
  const X = (x: number) => pad.l + axisFraction(x, range.xMin, range.xMax, range.scale) * (W - pad.l - pad.r);
  const Y = (y: number) => {
    const f = Math.min(1.05, Math.max(-0.02, axisFraction(y, range.yMin, range.yMax, range.scale)));
    return H - pad.b - f * (H - pad.t - pad.b);
  };

  const paths = useMemo(
    () =>
      fs.map((f) => {
        const xs = axisPoints(range.xMin, range.xMax, range.scale, 400);
        return xs
          .map((x, k) => {
            const y = evaluate(f.expr, x);
            return `${k === 0 ? 'M' : 'L'}${X(x).toFixed(1)},${Y(Number.isFinite(y) ? y : range.yMax * 2).toFixed(1)}`;
          })
          .join(' ');
      }),
    // X and Y depend only on these
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fs, range, W, H],
  );

  // Which curves are visible at this frame; which crossings / probe / regions.
  const curvesShown = plan.slice(0, frames.frame + 1).filter((f) => f.kind === 'curve').length;
  const drawing = current?.kind === 'curve' ? current.index : null;
  const crosses = plan.slice(0, frames.frame + 1).filter((f): f is ChartFrame & { x: number } => f.kind === 'cross' && f.x !== undefined);
  const probe = (diagram.interactive && frames.isLast ? tryN : null) ?? (current?.kind === 'probe' ? (current.x ?? null) : null);
  const regions = current?.kind === 'regions' ? (current.x ?? null) : null;
  const t = (d: number) => transitionFor(frames, { duration: d, ease: 'easeOut' });

  const probeValues = probe !== null ? fs.map((f) => evaluate(f.expr, probe)) : [];
  // the probe's labels: next to their dots, pushed apart so two close values never overlap
  const labelYs = (() => {
    if (probe === null) return [] as number[];
    // inside the chart (clear of its top edge and of the "N ≈ …" crossing label at the bottom)
    const lo = pad.t + 16;
    const hi = H - pad.b - 30;
    const want = fs.map((_, k) => Math.max(lo, Math.min(hi, Y(probeValues[k] as number) + (k === 0 ? -8 : 16))));
    const order = want.map((y, k) => ({ y, k })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < order.length; i++) {
      const prev = order[i - 1] as { y: number };
      const cur = order[i] as { y: number };
      if (cur.y - prev.y < 18) cur.y = prev.y + 18;
    }
    // pushed past the bottom limit: move the whole stack up
    const over = (order.at(-1)?.y ?? 0) - hi;
    if (over > 0) for (const o of order) o.y -= over;
    const out: number[] = [];
    for (const o of order) out[o.k] = o.y;
    return out;
  })();
  const lowest = probeValues.length ? probeValues.indexOf(Math.min(...probeValues)) : -1;

  const xTicks = ticks(range.xMin, range.xMax, range.scale).filter((v) => v >= range.xMin && v <= range.xMax);
  const yTicks = ticks(range.yMin, range.yMax, range.scale);
  const describe = `Chart of iterations against N from ${formatNumber(range.xMin)} to ${formatNumber(range.xMax)}${range.scale === 'log' ? ' (log scale)' : ''}: ${fs
    .map((f) => `${f.label} = ${pretty(f.expr)}`)
    .join(', ')}.${crosses.length ? ` They cross at N ≈ ${crosses.map((c) => crossText(c.x)).join(', ')}.` : ''}`;

  return (
    <AnimatedDiagram frames={frames} narration={narration[frames.frame]}>
      <div className="gc-chart" ref={ref}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={describe} className="gc-svg">
          {/* regions */}
          {regions !== null && (
            <g className="gc-regions">
              {[0, 1].map((side) => {
                const x0 = side === 0 ? pad.l : X(regions);
                const x1 = side === 0 ? X(regions) : W - pad.r;
                const sample = side === 0 ? Math.max(range.xMin, range.scale === 'log' ? regions / 2 : (range.xMin + regions) / 2) : range.scale === 'log' ? Math.min(range.xMax, regions * 2) : (regions + range.xMax) / 2;
                const vals = fs.slice(0, 2).map((f) => evaluate(f.expr, sample));
                const k = (vals[0] ?? 0) <= (vals[1] ?? 0) ? 0 : 1;
                const f = fs[k] as GrowthFunction;
                return (
                  <motion.g key={side} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t(0.4)}>
                    <rect x={x0} y={pad.t} width={Math.max(0, x1 - x0)} height={H - pad.t - pad.b} fill={INK[colorOf(f, k)]} opacity={0.08} />
                    {/* centred over its region, but never closer than 10px to the chart's edges */}
                    <text x={Math.min(W - 10 - labelW(`${f.label} faster`) / 2, Math.max(10 + labelW(`${f.label} faster`) / 2, (x0 + x1) / 2))} y={pad.t + 16} textAnchor="middle" className="gc-region-label" fill={INK[colorOf(f, k)]}>
                      {f.label} faster
                    </text>
                  </motion.g>
                );
              })}
            </g>
          )}

          {/* axes and ticks */}
          <g className="gc-axis" aria-hidden="true">
            {yTicks.map((v) => (
              <g key={`y${v}`}>
                <line x1={pad.l} x2={W - pad.r} y1={Y(v)} y2={Y(v)} className="gc-grid" />
                <text x={pad.l - 6} y={Y(v) + 4} textAnchor="end">
                  {shortNumber(v)}
                </text>
              </g>
            ))}
            {xTicks.map((v) => (
              <text key={`x${v}`} x={X(v)} y={H - pad.b + 16} textAnchor="middle">
                {shortNumber(v)}
              </text>
            ))}
            <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} className="gc-axis-line" />
            <line x1={pad.l} x2={pad.l} y1={pad.t} y2={H - pad.b} className="gc-axis-line" />
            <text x={W - pad.r} y={H - 6} textAnchor="end" className="gc-axis-name">
              N{range.scale === 'log' ? ' (log scale)' : ''}
            </text>
            <text x={pad.l + 4} y={pad.t - 4} className="gc-axis-name">
              iterations
            </text>
          </g>

          {/* curves */}
          <defs>
            <clipPath id={`gc-clip-${variant}`}>
              <rect x={pad.l} y={pad.t - 4} width={W - pad.l - pad.r} height={H - pad.t - pad.b + 4} />
            </clipPath>
          </defs>
          <g clipPath={`url(#gc-clip-${variant})`}>
            {fs.map((f, k) =>
              k < curvesShown ? (
                <motion.path
                  key={`${variant}-${k}`}
                  {...(drawing === k ? { 'data-bubble-anchor': '' } : {})}
                  d={paths[k]}
                  fill="none"
                  stroke={INK[colorOf(f, k)]}
                  strokeWidth={3}
                  strokeDasharray={DASH[k]}
                  strokeLinecap="round"
                  initial={drawing === k ? { pathLength: 0 } : false}
                  animate={{ pathLength: 1 }}
                  transition={t(1.2)}
                />
              ) : null,
            )}
          </g>
          {fs.map((f, k) => {
            // while a probe is shown its own labels name the curves (the legend does too): the end
            // labels would collide with them
            if (k >= curvesShown || probe !== null || regions !== null) return null;
            const yEnd = Math.max(pad.t + 10, Math.min(H - pad.b - 4, Y(evaluate(f.expr, range.xMax))));
            return (
              <text key={`l${k}`} x={W - pad.r - 4} y={yEnd - 8 + k * 2} textAnchor="end" className="gc-curve-label" fill={INK[colorOf(f, k)]}>
                {f.label}
              </text>
            );
          })}

          {/* crossings */}
          {crosses.map((c, k) => {
            const y = evaluate((fs[0] as GrowthFunction).expr, c.x);
            const isNew = plan[frames.frame] === c;
            return (
              <motion.g key={`c${k}`} {...(isNew ? { 'data-bubble-anchor': '' } : {})} initial={isNew ? { opacity: 0, scale: 0.6 } : false} animate={{ opacity: 1, scale: 1 }} transition={t(0.4)} style={{ transformOrigin: `${X(c.x)}px ${Y(y)}px` }}>
                <line x1={X(c.x)} x2={X(c.x)} y1={Y(y)} y2={H - pad.b} className="gc-dash" />
                <circle cx={X(c.x)} cy={Y(y)} r={6} className="gc-cross-dot" />
                <text x={Math.min(W - pad.r - 50, Math.max(pad.l + 50, X(c.x)))} y={H - pad.b - 8} textAnchor="middle" className="gc-cross-label">
                  N ≈ {crossText(c.x)}
                </text>
              </motion.g>
            );
          })}

          {/* probe */}
          {probe !== null && (
            <g className="gc-probe">
              <line x1={X(probe)} x2={X(probe)} y1={pad.t} y2={H - pad.b} className="gc-probe-line" />
              {fs.map((f, k) => {
                const v = probeValues[k] as number;
                const cy = Y(v);
                // the label goes right of the dot unless it would leave the chart there
                const text = `${f.label} = ${formatNumber(v)}`;
                const fitsRight = X(probe) + 10 + labelW(text) <= W - 10;
                const fitsLeft = X(probe) - 10 - labelW(text) >= 10;
                const right = fitsRight && fitsLeft ? X(probe) < W * 0.6 : fitsRight || !fitsLeft;
                const ly = labelYs[k] ?? cy;
                return (
                  <g key={k}>
                    {k === lowest && <circle cx={X(probe)} cy={cy} r={11} className="gc-ring" data-bubble-anchor="" />}
                    <circle cx={X(probe)} cy={cy} r={5} fill={INK[colorOf(f, k)]} />
                    {/* neither side has room (a narrow chart): centred on the dot, kept inside the chart */}
                    <text
                      x={fitsRight || fitsLeft ? X(probe) + (right ? 10 : -10) : Math.min(W - 10 - labelW(text) / 2, Math.max(10 + labelW(text) / 2, X(probe)))}
                      y={ly}
                      textAnchor={fitsRight || fitsLeft ? (right ? 'start' : 'end') : 'middle'}
                      className="gc-probe-label"
                    >
                      {f.label} = {formatNumber(v)}
                    </text>
                  </g>
                );
              })}
            </g>
          )}
        </svg>
        {/* the legend repeats the formulas (and works without color) */}
        <ul className="gc-legend">
          {fs.map((f, k) => (
            <li key={k}>
              <svg width="26" height="10" aria-hidden="true">
                <line x1="1" x2="25" y1="5" y2="5" stroke={INK[colorOf(f, k)]} strokeWidth="3" strokeDasharray={DASH[k]} />
              </svg>
              <span>
                <strong>{f.label}</strong>: {pretty(f.expr)}
              </span>
            </li>
          ))}
        </ul>
        {note && (
          <div className="extra-box gc-note">
            <ExtraLabel />
            <p className="extra-box__line">{note}</p>
          </div>
        )}
        {diagram.interactive && frames.isLast && <TrySlider fs={fs} value={tryN} onChange={setTryN} xMin={range.xMin} xMax={range.xMax} scale={range.scale} />}
      </div>
    </AnimatedDiagram>
  );
}

function TrySlider({
  fs,
  value,
  onChange,
  xMin,
  xMax,
  scale,
}: {
  fs: GrowthFunction[];
  value: number | null;
  onChange: (n: number | null) => void;
  xMin: number;
  xMax: number;
  scale: 'linear' | 'log';
}) {
  const id = useId();
  const STEPS = 400;
  const toN = (s: number) => {
    const raw = axisPoints(xMin, xMax, scale, STEPS + 1)[s] ?? xMin;
    return raw >= 10 ? Math.round(raw) : Math.round(raw * 100) / 100;
  };
  const fromN = (n: number) => Math.round(axisFraction(n, xMin, xMax, scale) * STEPS);
  const n = value ?? toN(Math.round(STEPS / 2));
  const values = fs.map((f) => evaluate(f.expr, n));
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const same = hi > 0 && (hi - lo) / hi < 0.005;
  const winner = fs[values.indexOf(lo)];
  return (
    <div className="extra-box gc-try">
      <ExtraLabel title="Try it" />
      <label htmlFor={id} className="gc-try__label">
        N = <strong>{formatNumber(n)}</strong>
      </label>
      <input id={id} type="range" min={0} max={STEPS} value={fromN(n)} onChange={(e) => onChange(toN(Number(e.target.value)))} aria-valuetext={`N = ${formatNumber(n)}`} />
      <p className="extra-box__line" aria-live="polite">
        {fs.map((f, k) => `${f.label} = ${formatNumber(values[k] as number)}`).join(', ')} → {same ? 'about the same' : `${winner?.label ?? ''} does fewer iterations`}
      </p>
    </div>
  );
}
