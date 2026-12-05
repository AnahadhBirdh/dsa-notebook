import { describe, expect, it } from 'vitest';
import { box, diagonalOrder, dropDelay, iso, pt, slab, stack } from './iso';

describe('isometric kit', () => {
  const g = iso(250, 150);
  it('projects x = (i − j)·18, y = (i + j)·9 − z', () => {
    expect(pt(g, 0, 0)).toEqual([250, 150]);
    expect(pt(g, 10, 0)).toEqual([430, 240]);
    expect(pt(g, 0, 10)).toEqual([70, 240]);
    expect(pt(g, 1, 1, 14)).toEqual([250, 154]);
  });
  it('a cube is inset to 78% and 14 high; order is back to front then layer', () => {
    const c = box(g, 0, 0);
    expect(c.topCenter).toEqual([250, 159 - 14]);
    expect(box(g, 1, 0).order).toBeGreaterThan(c.order);
    expect(box(g, 0, 0, { layer: 1 }).order).toBeGreaterThan(c.order);
    expect(stack(g, 0, 0, 3)).toHaveLength(3);
  });
  it('the tray (10 × 10) has 22 grid lines and its corners where the design has them', () => {
    const s = slab(g, 0, 0, 10, 10);
    expect(s.grid).toHaveLength(22);
    expect(s.corners).toEqual({ back: [250, 150], right: [430, 240], front: [250, 330], left: [70, 240] });
  });
  it('fills a 10 × 10 tray in diagonal order and staggers drops 9 ms apart, at most 1.1 s', () => {
    const o = diagonalOrder(10, 10);
    expect(o).toHaveLength(100);
    expect(o.slice(0, 3)).toEqual([[0, 0], [0, 1], [1, 0]]);
    expect(dropDelay(3)).toBe(27);
    expect(dropDelay(500)).toBe(1100);
  });
});
