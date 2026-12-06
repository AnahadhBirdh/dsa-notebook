// A strip of isometric tiles for the v2.4 scenes (docs/UI_V2_4_ALL.md section 2): one tile per item
// (a value of a loop variable, a number 1…n, a variable's box), wrapped into rows, with an optional
// cube standing on the current tile. Tiles can rise (a factor) and take a tone: done (soft ink),
// on (ink), good (green), bad (red, only for errors / a false check), faded or later (45%).
// Real text on every tile. viewBox 900 × H, scaled to the card's width.
import { useId } from 'react';
import { box, iso } from '../../scenes/iso/iso';
import { Cube, IsoDefs } from './iso/IsoKit';

export interface StripItem {
  top: string;
  sub?: string;
  tone?: 'done' | 'on' | 'good' | 'bad' | 'faded' | 'later' | 'blank';
  /** Rise (in cube heights) above the floor: a factor stands up. */
  raise?: number;
  /** A small mark above the tile ("1", "2" for pair badges). */
  badge?: string;
}

const W = 900;

export function IsoStrip({ items, perRow = 12, cursor, cursorLabel, height = 400, label }: { items: StripItem[]; perRow?: number; cursor?: number | null; cursorLabel?: string; height?: number; label: string }) {
  const id = useId().replace(/:/g, '');
  const per = Math.max(1, Math.min(perRow, items.length));
  const rows = Math.ceil(items.length / per);
  const wide = items.some((it) => (it.sub ?? '').length > 0 || it.top.length > 4);
  const span = wide ? 1.7 : 1.2; // tile footprint along the row
  const ni = (per - 1) * span + span * 0.86;
  const ROW = 3; // room between rows, so a raised tile never hides the row behind it
  const nj = (rows - 1) * ROW + 1.8; // the last row is 1.8 deep
  const maxRaise = Math.max(0, ...items.map((it) => it.raise ?? 0));
  // fill the width; the picture is as tall as its drawing needs (at least `height` × 0.6)
  const scale = Math.min(5, (W - 60) / ((ni + nj) * 18));
  const drawH = (ni + nj) * 9 * scale + (maxRaise * 0.6 + 2.5) * 14 * scale;
  const H = Math.max(Math.round(height * 0.6), Math.round(drawH + 40));
  // the type grows with the tiles (16px at the usual size, up to 30px on big tiles)
  const fs = Math.round(Math.min(30, Math.max(16, 7 * scale)));
  const probe = iso(0, 0, scale);
  const left = -nj * probe.hw;
  const right = ni * probe.hw;
  const top = -(maxRaise + 2.5) * probe.ch;
  const bottom = (ni + nj) * probe.hh;
  const g = iso(W / 2 - (left + right) / 2, (H - (bottom - top)) / 2 - top + 6, scale);
  const cells = items.map((it, k) => {
    const col = k % per;
    const row = Math.floor(k / per);
    const h = g.ch * (0.5 + (it.raise ?? 0) * 0.6);
    const geo = box(g, col * span, row * ROW, { di: span * 0.86, dj: 1.8, h, inset: 0.92 });
    return { it, k, geo, order: row * 1000 + col };
  });
  const cur = cursor !== null && cursor !== undefined ? cells[cursor] : undefined;
  return (
    <svg className="iso-strip" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <IsoDefs id={id} />
      {cells
        .sort((a, b) => a.order - b.order)
        .filter(({ it }) => it.tone !== 'blank')
        .map(({ it, k, geo }) => (
          <g key={k} className={`strip-tile is-${it.tone ?? 'later'}${(it.raise ?? 0) > 0 ? ' is-raised' : ''}`} data-anchor={`tile:${k}`}>
            <polygon className="strip-tile__side" points={geo.left} />
            <polygon className="strip-tile__side is-r" points={geo.right} />
            <polygon className="strip-tile__top" points={geo.top} />
            <text className="strip-tile__t" x={geo.topCenter[0]} y={geo.topCenter[1] + (it.sub ? -0.45 * fs : 0.33 * fs)} textAnchor="middle" fontSize={fs}>
              {it.top}
            </text>
            {it.sub && (
              <text className="strip-tile__s" x={geo.topCenter[0]} y={geo.topCenter[1] + 0.95 * fs} textAnchor="middle" fontSize={Math.round(fs * 0.8)}>
                {it.sub}
              </text>
            )}
            {it.badge && (
              <text className="strip-tile__badge" x={geo.topCenter[0]} y={geo.topCenter[1] - 22} textAnchor="middle">
                {it.badge}
              </text>
            )}
          </g>
        ))}
      {cur && (
        <g className="strip-cursor" data-anchor="cursor">
          <Cube geo={box(g, (cur.k % per) * span + span * 0.18, Math.floor(cur.k / per) * ROW + 0.45, { z0: g.ch * (0.5 + (cur.it.raise ?? 0) * 0.6), di: span * 0.5, dj: 0.9, h: g.ch * 1.6, inset: 1 })} id={id} tone="ink" />
          {cursorLabel && (
            <text className="strip-cursor__t" x={cur.geo.topCenter[0]} y={cur.geo.topCenter[1] - g.ch * 2.6 - 6} textAnchor="middle">
              {cursorLabel}
            </text>
          )}
        </g>
      )}
    </svg>
  );
}
