// The crop maths of profile photos (avatar.ts): the frame is always covered, zoom stays in range,
// and the saved square is exactly the part of the photo the student framed.
import { describe, expect, it } from 'vitest';
import { clampCrop, MAX_ZOOM, photoSize, sourceRect } from './avatar';

describe('profile photo crop', () => {
  it('at zoom 1 the short side fills the frame and the square is the middle', () => {
    expect(photoSize(600, 300, 1)).toEqual({ w: 2, h: 1 });
    expect(sourceRect({ zoom: 1, x: 0, y: 0 }, 600, 300)).toEqual({ sx: 150, sy: 0, sw: 300, sh: 300 });
    expect(sourceRect({ zoom: 1, x: 0, y: 0 }, 300, 600)).toEqual({ sx: 0, sy: 150, sw: 300, sh: 300 });
  });
  it('moving the photo right shows more of its left side, up to its edge', () => {
    expect(sourceRect({ zoom: 1, x: 0.25, y: 0 }, 600, 300)).toEqual({ sx: 75, sy: 0, sw: 300, sh: 300 });
    // too far: stopped at the left edge (no empty strip)
    expect(sourceRect({ zoom: 1, x: 3, y: 0 }, 600, 300).sx).toBe(0);
    expect(sourceRect({ zoom: 1, x: -3, y: 0 }, 600, 300).sx).toBe(300);
    // a square photo at zoom 1 cannot move at all
    expect(clampCrop({ zoom: 1, x: 0.4, y: -0.4 }, 500, 500)).toEqual({ zoom: 1, x: 0, y: 0 });
  });
  it('zooming in frames a smaller part, and zoom stays between 1 and 4', () => {
    expect(sourceRect({ zoom: 2, x: 0, y: 0 }, 600, 300)).toEqual({ sx: 225, sy: 75, sw: 150, sh: 150 });
    expect(clampCrop({ zoom: 9, x: 0, y: 0 }, 600, 300).zoom).toBe(MAX_ZOOM);
    expect(clampCrop({ zoom: 0.2, x: 0, y: 0 }, 600, 300).zoom).toBe(1);
  });
  it('the framed square always lies inside the photo', () => {
    for (const [w, h] of [[600, 300], [300, 600], [4000, 3000], [256, 256]] as const) {
      for (const zoom of [1, 1.5, 2.7, 4]) for (const x of [-2, -0.3, 0, 0.3, 2]) for (const y of [-2, -0.3, 0, 0.3, 2]) {
        const r = sourceRect({ zoom, x, y }, w, h);
        expect(r.sx).toBeGreaterThanOrEqual(-1e-9);
        expect(r.sy).toBeGreaterThanOrEqual(-1e-9);
        expect(r.sx + r.sw).toBeLessThanOrEqual(w + 1e-9);
        expect(r.sy + r.sh).toBeLessThanOrEqual(h + 1e-9);
        expect(r.sw).toBeCloseTo(r.sh, 9);
      }
    }
  });
});
