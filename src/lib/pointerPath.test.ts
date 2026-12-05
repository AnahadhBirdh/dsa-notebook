import { describe, expect, it } from 'vitest';
import { half, pathHits, pointerRoute } from './pointerPath';

const scene = { left: 0, top: 0, right: 400, bottom: 300 };

describe('pointer route (docs/UI_V2_1.md section 1)', () => {
  it('side lane: tail → gutter → anchor level → the anchor’s right edge', () => {
    const p = pointerRoute([440, 40], { left: 100, top: 100, right: 140, bottom: 120 }, scene, true, []);
    expect(p).toEqual([[440, 40], [420, 40], [420, 110], [140, 110]]);
  });
  it('avoids a text box: takes the route over the top of the anchor', () => {
    const label = { left: 200, top: 100, right: 300, bottom: 120 };
    const p = pointerRoute([440, 40], { left: 100, top: 100, right: 140, bottom: 120 }, scene, true, [label]);
    expect(pathHits(p, [label])).toBe(false);
    expect(p.at(-1)).toEqual([120, 100]);
  });
  it('lane under the scene: goes up from the tail and along the scene’s left', () => {
    const p = pointerRoute([24, 330], { left: 100, top: 100, right: 140, bottom: 120 }, scene, false, []);
    expect(p[0]).toEqual([24, 330]);
    expect(p.at(-1)).toEqual([100, 110]);
  });
  it('rounds to 0.5 px', () => {
    expect(half(10.26)).toBe(10.5);
    expect(half(10.24)).toBe(10);
  });
});
