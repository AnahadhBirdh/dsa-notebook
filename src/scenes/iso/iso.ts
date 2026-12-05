// The 3D scene kit's geometry (docs/UI_V2.md section 6): an isometric projection and builders that
// return ready-made polygon point strings, so components only draw. Pure functions, no React.
//   projection   x = ox + (i − j)·hw,  y = oy + (i + j)·hh − z      (tile 36 × 18, cube height 14)
//   cubes        inset to 78% of a tile so the gaps show; drawn back to front: i + j, then layer

export type P = readonly [number, number];

export interface Iso {
  ox: number;
  oy: number;
  /** half a tile's width (18) and height (9), the cube height (14), all × scale */
  hw: number;
  hh: number;
  ch: number;
}

export const TILE_HW = 18;
export const TILE_HH = 9;
export const CUBE_H = 14;
export const INSET = 0.78;

export const iso = (ox: number, oy: number, scale = 1): Iso => ({ ox, oy, hw: TILE_HW * scale, hh: TILE_HH * scale, ch: CUBE_H * scale });

/** The screen point of grid point (i, j) at height z. */
export const pt = (g: Iso, i: number, j: number, z = 0): P => [g.ox + (i - j) * g.hw, g.oy + (i + j) * g.hh - z];

export const pts = (ps: readonly P[]) => ps.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

export interface BoxGeo {
  /** draw order: back to front (i + j), then by layer */
  order: number;
  top: string;
  left: string;
  right: string;
  /** the middle of the top face (where an anchor dot or a label goes) */
  topCenter: P;
}

/**
 * A box on the grid: footprint (i, j) … (i + di, j + dj), from height z0 up by h; `inset` shrinks
 * the footprint around its centre (0.78 for cubes, 1 for blocks that fill their tiles).
 */
export function box(g: Iso, i: number, j: number, opts: { di?: number; dj?: number; z0?: number; h?: number; inset?: number; layer?: number } = {}): BoxGeo {
  const { di = 1, dj = 1, z0 = 0, h = g.ch, inset = INSET, layer = 0 } = opts;
  const pad = (1 - inset) / 2;
  const i0 = i + pad * di;
  const i1 = i + di - pad * di;
  const j0 = j + pad * dj;
  const j1 = j + dj - pad * dj;
  const zt = z0 + h;
  const A = (z: number) => pt(g, i0, j0, z); // back
  const B = (z: number) => pt(g, i1, j0, z); // right
  const C = (z: number) => pt(g, i1, j1, z); // front
  const D = (z: number) => pt(g, i0, j1, z); // left
  return {
    order: (i + j) * 1000 + layer,
    top: pts([A(zt), B(zt), C(zt), D(zt)]),
    left: pts([D(zt), C(zt), C(z0), D(z0)]),
    right: pts([C(zt), B(zt), B(z0), C(z0)]),
    topCenter: pt(g, (i0 + i1) / 2, (j0 + j1) / 2, zt),
  };
}

/** A stack of `count` cubes on tile (i, j), one per layer, bottom first. */
export const stack = (g: Iso, i: number, j: number, count: number, z0 = 0): BoxGeo[] =>
  Array.from({ length: count }, (_, layer) => box(g, i, j, { z0: z0 + layer * g.ch, layer }));

export interface SlabGeo {
  top: string;
  left: string;
  right: string;
  /** the tile grid on the paper top */
  grid: { x1: number; y1: number; x2: number; y2: number }[];
  /** the four top corners: back, right, front, left */
  corners: { back: P; right: P; front: P; left: P };
  /** the soft ellipse under it */
  shadow: { cx: number; cy: number; rx: number; ry: number };
}

/** A platform (tray, memory bank, track): ni × nj tiles, `depth` px thick, its top at z = 0. */
export function slab(g: Iso, i: number, j: number, ni: number, nj: number, depth = 22): SlabGeo {
  const back = pt(g, i, j);
  const right = pt(g, i + ni, j);
  const front = pt(g, i + ni, j + nj);
  const left = pt(g, i, j + nj);
  const down = ([x, y]: P): P => [x, y + depth];
  const grid: SlabGeo['grid'] = [];
  for (let k = 0; k <= ni; k++) {
    const [x1, y1] = pt(g, i + k, j);
    const [x2, y2] = pt(g, i + k, j + nj);
    grid.push({ x1, y1, x2, y2 });
  }
  for (let k = 0; k <= nj; k++) {
    const [x1, y1] = pt(g, i, j + k);
    const [x2, y2] = pt(g, i + ni, j + k);
    grid.push({ x1, y1, x2, y2 });
  }
  const cx = (left[0] + right[0]) / 2;
  return {
    top: pts([back, right, front, left]),
    left: pts([left, front, down(front), down(left)]),
    right: pts([front, right, down(right), down(front)]),
    grid,
    corners: { back, right, front, left },
    shadow: { cx, cy: front[1] + depth - (front[1] - back[1]) * 0.25, rx: (right[0] - left[0]) * 0.6, ry: (front[1] - back[1]) * 0.28 + depth * 0.5 },
  };
}

/** The outline of a slab's top lifted by z (a ghost tray rising). */
export const lifted = (s: SlabGeo, z: number) => pts([s.corners.back, s.corners.right, s.corners.front, s.corners.left].map(([x, y]) => [x, y - z] as const));

/** Tiles of an n × n grid in back-to-front order (by diagonal i + j, then i). */
export function diagonalOrder(ni: number, nj: number): [number, number][] {
  const out: [number, number][] = [];
  for (let d = 0; d <= ni + nj - 2; d++) for (let i = 0; i < ni; i++) {
    const j = d - i;
    if (j >= 0 && j < nj) out.push([i, j]);
  }
  return out;
}

/** A leader line: a curve from (x1, y1) to (x2, y2) leaving horizontally. */
export const leader = (x1: number, y1: number, x2: number, y2: number) => `M${x1.toFixed(1)} ${y1.toFixed(1)} C ${(x1 + (x2 > x1 ? 32 : -32)).toFixed(1)} ${y1.toFixed(1)}, ${(x2 - (x2 > x1 ? 30 : -30)).toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;

/** The drop delay of the k-th cube: 9 ms apart, at most 1.1 s (docs/UI_V2.md section 6). */
export const dropDelay = (k: number) => Math.min(k * 9, 1100);

/** Pattern ids of one scene's <svg> (from useId, so two scenes on a page never clash). */
export const patternIds = (id: string) => ({ ruledL: `${id}-rl`, ruledR: `${id}-rr`, slabL: `${id}-sl`, slabR: `${id}-sr` });
