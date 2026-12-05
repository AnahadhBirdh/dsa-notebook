// The 3D scene kit's drawing parts (docs/UI_V2.md section 6): paper cubes with ruled-line faces (red
// "bad" cubes), slabs with a paper top and a grid, leader chips, the stopwatch and the key. Each
// scene is ONE <svg>; <IsoDefs> goes in it once, and the parts use its pattern ids. Colours are
// tokens (style / classes), motion is CSS (src/styles/iso.css: drop, rise, pulse, ring).

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { leader, patternIds, type BoxGeo, type SlabGeo } from '../../../scenes/iso/iso';

export function IsoDefs({ id }: { id: string }) {
  const p = patternIds(id);
  return (
    <defs>
      <pattern id={p.ruledL} width="8" height="5" patternUnits="userSpaceOnUse">
        <rect width="8" height="5" style={{ fill: 'var(--ruled-1)' }} />
        <path d="M0 4.5H8" strokeWidth="1" style={{ stroke: 'var(--ruled-1-line)' }} />
      </pattern>
      <pattern id={p.ruledR} width="8" height="5" patternUnits="userSpaceOnUse">
        <rect width="8" height="5" style={{ fill: 'var(--ruled-2)' }} />
        <path d="M0 4.5H8" strokeWidth="1" style={{ stroke: 'var(--ruled-2-line)' }} />
      </pattern>
      <pattern id={p.slabL} width="10" height="6" patternUnits="userSpaceOnUse">
        <rect width="10" height="6" style={{ fill: 'var(--slab-1)' }} />
        <path d="M0 5.5H10" strokeWidth="1" style={{ stroke: 'var(--slab-1-line)' }} />
      </pattern>
      <pattern id={p.slabR} width="10" height="6" patternUnits="userSpaceOnUse">
        <rect width="10" height="6" style={{ fill: 'var(--slab-2)' }} />
        <path d="M0 5.5H10" strokeWidth="1" style={{ stroke: 'var(--slab-2-line)' }} />
      </pattern>
    </defs>
  );
}

export type CubeTone = 'paper' | 'bad' | 'ink';

interface CubeProps {
  geo: BoxGeo;
  id: string;
  tone?: CubeTone;
  /** drop in (550 ms, a small bounce) after this many ms; undefined: no drop */
  dropDelay?: number;
  opacity?: number;
  className?: string;
}

/** A notebook-paper cube: paper top, ruled left and right faces, thin purple edges. */
export function Cube({ geo, id, tone = 'paper', dropDelay, opacity, className = '' }: CubeProps) {
  const p = patternIds(id);
  const style: CSSProperties = dropDelay === undefined ? {} : { animationDelay: `${dropDelay}ms` };
  const faces = tone === 'paper' ? { left: `url(#${p.ruledL})`, right: `url(#${p.ruledR})` } : undefined;
  return (
    <g className={`iso-cube is-${tone}${dropDelay !== undefined ? ' iso-drop' : ''} ${className}`} style={style} opacity={opacity}>
      <polygon className="iso-cube__left" points={geo.left} fill={faces?.left} />
      <polygon className="iso-cube__right" points={geo.right} fill={faces?.right} />
      <polygon className="iso-cube__top" points={geo.top} />
    </g>
  );
}

/** A platform: dark ruled sides, a paper top with its grid, a red rim in an error state. */
export function Slab({ geo, id, bad = false, children }: { geo: SlabGeo; id: string; bad?: boolean; children?: ReactNode }) {
  const p = patternIds(id);
  return (
    <g className={`iso-slab${bad ? ' is-bad' : ''}`}>
      <ellipse className="iso-shadow" cx={geo.shadow.cx} cy={geo.shadow.cy} rx={geo.shadow.rx} ry={geo.shadow.ry} />
      <polygon className="iso-slab__side" points={geo.left} fill={`url(#${p.slabL})`} />
      <polygon className="iso-slab__side" points={geo.right} fill={`url(#${p.slabR})`} />
      <polygon className="iso-slab__top" points={geo.top} />
      {geo.grid.map((l, k) => (
        <line key={k} className="iso-slab__grid" x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} />
      ))}
      {children}
    </g>
  );
}

/**
 * A leader chip: a pill (dark fill, coloured border, pulsing dot, mono text) joined to its target by
 * a curve ending in a dot. It sizes itself to its text (measured once fonts are ready) with 12px
 * side padding, up to `maxWidth`; longer text wraps to a second line, then ends in "…" with the
 * whole text as a tooltip (docs/UI_V2_1.md section 3).
 */
export function LeaderChip({ x, y, maxWidth = 240, text, tone, to, anchor }: { x: number; y: number; maxWidth?: number; text: string; tone: 'good' | 'bad' | 'ink'; to?: readonly [number, number]; anchor?: string }) {
  const measure = useRef<SVGTextElement>(null);
  const [fit, setFit] = useState<{ text: string; lines: string[]; width: number } | null>(null);
  useLayoutEffect(() => {
    const el = measure.current;
    if (!el) return;
    const run = () => {
      const len = (t: string) => {
        el.textContent = t;
        return el.getComputedTextLength();
      };
      const room = maxWidth - 46;
      let lines = [text];
      if (len(text) > room) {
        const words = text.split(' ');
        let first = '';
        for (const w of words) {
          const next = first ? `${first} ${w}` : w;
          if (len(next) > room && first) break;
          first = next;
        }
        let second = text.slice(first.length).trim();
        if (second && len(second) > room) {
          while (second.length > 1 && len(`${second}…`) > room) second = second.slice(0, -1);
          second = `${second}…`;
        }
        lines = second ? [first, second] : [first];
      }
      const width = Math.min(maxWidth, Math.ceil(Math.max(...lines.map(len))) + 46);
      el.textContent = '';
      setFit({ text, lines, width });
    };
    run();
    void document.fonts?.ready.then(run);
  }, [text, maxWidth]);
  const lines = fit?.text === text ? fit.lines : [text];
  const width = fit?.text === text ? fit.width : Math.min(maxWidth, text.length * 8.4 + 46);
  const h = lines.length > 1 ? 56 : 40;
  const right = x + width;
  const cy = y + h / 2;
  const cut = lines.join(' ') !== text;
  return (
    <g className={`iso-chip is-${tone}`} data-anchor={anchor}>
      {cut && <title>{text}</title>}
      <rect className="iso-chip__pill" x={x} y={y} width={width} height={h} rx={20} />
      <circle className="iso-chip__dot iso-pulse" cx={x + 20} cy={cy} r={5} />
      <text className="iso-chip__text" x={x + 34} y={lines.length > 1 ? y + 23 : cy + 5}>
        {lines.map((l, k) => (
          <tspan key={k} x={x + 34} dy={k === 0 ? 0 : 17}>
            {l}
          </tspan>
        ))}
      </text>
      {/* an invisible copy for measuring */}
      <text ref={measure} className="iso-chip__text iso-measure" x={0} y={0} aria-hidden="true" />
      {to && (
        <>
          <path className="iso-chip__line" d={to[0] >= x + width / 2 ? leader(right, cy, to[0], to[1]) : leader(x, cy, to[0], to[1])} />
          <circle className="iso-chip__end" cx={to[0]} cy={to[1]} r={4} />
        </>
      )}
    </g>
  );
}

/** The judge stopwatch: an 8px ring that fills (green, red past the limit), the value, "of 1 s". */
export function Stopwatch({ cx, cy, r = 40, fraction, over, value, under = 'of 1 s', caption, anchor }: { cx: number; cy: number; r?: number; fraction: number; over: boolean; value: string; under?: string; caption?: string; anchor?: string }) {
  const circ = 2 * Math.PI * r;
  const f = Math.max(0.02, Math.min(1, fraction));
  return (
    <g className={`iso-watch${over ? ' is-over' : ''}`} data-anchor={anchor}>
      <circle className="iso-watch__track" cx={cx} cy={cy} r={r} />
      <circle className="iso-watch__ring" cx={cx} cy={cy} r={r} strokeDasharray={`${(f * circ).toFixed(1)} ${circ.toFixed(1)}`} transform={`rotate(-90 ${cx} ${cy})`} />
      <rect className="iso-watch__crown" x={cx - 7} y={cy - r - 12} width={14} height={8} rx={2} />
      <text className="iso-watch__value" x={cx} y={cy + 4} textAnchor="middle">
        {value}
      </text>
      <text className="iso-watch__under" x={cx} y={cy + 20} textAnchor="middle">
        {under}
      </text>
      {caption && (
        <text className="iso-watch__caption" x={cx} y={cy + r + 22} textAnchor="middle">
          {caption}
        </text>
      )}
    </g>
  );
}

/** The key: one small paper cube and what it stands for ("1 cube = 10⁶ iterations"). */
export function IsoKey({ x, y, id, text, anchor }: { x: number; y: number; id: string; text: string; anchor?: string }) {
  const p = patternIds(id);
  return (
    <g className="iso-key" data-anchor={anchor}>
      <polygon className="iso-cube__top" points={`${x},${y} ${x + 12},${y - 6} ${x + 24},${y} ${x + 12},${y + 6}`} />
      <polygon className="iso-key__edge" points={`${x},${y} ${x + 12},${y + 6} ${x + 12},${y + 17} ${x},${y + 11}`} fill={`url(#${p.ruledL})`} />
      <polygon className="iso-key__edge" points={`${x + 12},${y + 6} ${x + 24},${y} ${x + 24},${y + 11} ${x + 12},${y + 17}`} fill={`url(#${p.ruledR})`} />
      <text className="iso-key__text" x={x + 34} y={y + 11}>
        {text}
      </text>
    </g>
  );
}
