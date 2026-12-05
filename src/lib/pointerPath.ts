// The pointer line's route (docs/UI_V2_1.md section 1), in stage-local coordinates (px from the
// stage's top-left). Pure, so it is unit-tested. The line starts at the bubble's tail, runs through
// the gutter beside the scene, and ends with a dot on the anchor's nearest edge. It must not cross a
// text box: of a few candidate routes, the first one that crosses none is used.

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export type Pt = [number, number];

/** Rounded to 0.5px (so tiny layout noise never changes the path). */
export const half = (v: number) => Math.round(v * 2) / 2;

const segHitsBox = ([x1, y1]: Pt, [x2, y2]: Pt, b: Box, pad = 1): boolean => {
  // axis-aligned segments only (the routes are elbows)
  const l = b.left - pad;
  const r = b.right + pad;
  const t = b.top - pad;
  const btm = b.bottom + pad;
  if (y1 === y2) return y1 > t && y1 < btm && Math.max(x1, x2) > l && Math.min(x1, x2) < r;
  if (x1 === x2) return x1 > l && x1 < r && Math.max(y1, y2) > t && Math.min(y1, y2) < btm;
  return false;
};

export const pathHits = (points: Pt[], boxes: Box[]) => points.some((p, k) => k > 0 && boxes.some((b) => segHitsBox(points[k - 1] as Pt, p, b)));

/**
 * side: the lane is beside the scene (tail on the bubble's left edge, gutter between scene and lane);
 * otherwise the lane is under it (tail on the bubble's top edge, the route goes up the scene's left).
 */
export function pointerRoute(tail: Pt, anchor: Box, scene: Box, side: boolean, texts: Box[]): Pt[] {
  const [tx, ty] = tail;
  const ax = (anchor.left + anchor.right) / 2;
  const ay = (anchor.top + anchor.bottom) / 2;
  const inScene = ax >= scene.left && ax <= scene.right && ay >= scene.top && ay <= scene.bottom;
  let candidates: Pt[][];
  if (!inScene) {
    // the anchor is in the lane (the code panel): straight to its nearest edge
    const x = Math.max(anchor.left, Math.min(tx, anchor.right));
    const y = Math.max(anchor.top, Math.min(ty, anchor.bottom));
    candidates = [[tail, [tx, y], [x, y]]];
  } else if (side) {
    const gx = (scene.right + tx) / 2;
    const over = scene.top - 6;
    const under = scene.bottom + 6;
    const lx = scene.left - 8;
    candidates = [
      [tail, [gx, ty], [gx, ay], [anchor.right, ay]],
      [tail, [gx, ty], [gx, anchor.top - 6], [ax, anchor.top - 6], [ax, anchor.top]],
      [tail, [gx, ty], [gx, anchor.bottom + 6], [ax, anchor.bottom + 6], [ax, anchor.bottom]],
      // over the top of the scene, then straight down to the anchor
      [tail, [gx, ty], [gx, over], [ax, over], [ax, anchor.top]],
      // under the scene, then straight up
      [tail, [gx, ty], [gx, under], [ax, under], [ax, anchor.bottom]],
      // around the scene's left side
      [tail, [gx, ty], [gx, over], [lx, over], [lx, ay], [anchor.left, ay]],
    ];
  } else if (ty <= scene.top) {
    // UI v2.4: the bubble bar is above the scene (tail on its bottom edge): down into the scene
    const down = Math.max(ty + 8, scene.top + 4);
    const gx = scene.left + 4;
    candidates = [
      [tail, [tx, down], [ax, down], [ax, anchor.top]],
      [tail, [tx, down], [gx, down], [gx, ay], [anchor.left, ay]],
      [tail, [tx, down], [gx, down], [gx, anchor.bottom + 6], [ax, anchor.bottom + 6], [ax, anchor.bottom]],
      [tail, [tx, down], [gx, down], [gx, anchor.top - 6], [ax, anchor.top - 6], [ax, anchor.top]],
    ];
  } else {
    const gx = scene.left - 8;
    const up = ty - 8;
    const rx = scene.right + 8;
    candidates = [
      [tail, [tx, up], [gx, up], [gx, ay], [anchor.left, ay]],
      [tail, [tx, up], [gx, up], [gx, anchor.bottom + 6], [ax, anchor.bottom + 6], [ax, anchor.bottom]],
      [tail, [tx, up], [gx, up], [gx, anchor.top - 6], [ax, anchor.top - 6], [ax, anchor.top]],
      // straight up from under the scene
      [tail, [tx, up], [ax, up], [ax, anchor.bottom]],
      // around the scene's right side
      [tail, [tx, up], [rx, up], [rx, ay], [anchor.right, ay]],
    ];
  }
  const rounded = candidates.map((c) => c.map(([x, y]) => [half(x), half(y)] as Pt));
  // the first route that crosses no text box; else the one that crosses the fewest
  const hits = (c: Pt[]) => texts.filter((b) => c.some((p, k) => k > 0 && segHitsBox(c[k - 1] as Pt, p, b))).length;
  let best = rounded[0] as Pt[];
  let bestHits = Infinity;
  for (const c of rounded) {
    const h = hits(c);
    if (h === 0) return c;
    if (h < bestHits) {
      best = c;
      bestHits = h;
    }
  }
  return best;
}
