// Part 30 (PROMPTS-PART30.md, Phase 116): the array scene's helpers, the vector trace (pointers,
// reads), the narration and the Variables' tested-now line, on Trapping Rain Water.
import { describe, expect, it } from 'vitest';
import { run } from '../playground/interpreter';
import { narrateArrayEvent } from '../playground/narrateArrays';
import { indexesAnArray, shapeOf } from '../playground/sceneShape';
import { traceRows } from '../playground/narrate';
import { arrayKey, convergingPair, defaultView, pointerTones, sceneCells, stillToCheck } from './arrayScene';
import { shortTested } from './v25';

export const TRAP = `class Solution {
public:
    int trap(vector<int>& height) {
        int left = 0, right = height.size() - 1;
        int leftMax = 0, rightMax = 0, water = 0;
        while (left < right) {
            if (height[left] < height[right]) {
                if (height[left] >= leftMax) leftMax = height[left];
                else water += leftMax - height[left];
                left++;
            } else {
                if (height[right] >= rightMax) rightMax = height[right];
                else water += rightMax - height[right];
                right--;
            }
        }
        return water;
    }
};
`;

const traceOf = (h: string) => run(TRAP, { trace: true, entry: 'trap', args: { height: h } });

describe('Trapping Rain Water (golden, checked with g++)', () => {
  it.each([
    ['[5,2,8,1,9,3,7,4,10,6]', '23'],
    ['[0,1,0,2,1,0,1,3,2,1,2,1]', '6'],
    ['[4,2,0,3,2,5]', '9'],
  ])('trap(%s) = %s', (h, want) => {
    const r = run(TRAP, { entry: 'trap', args: { height: h } });
    expect(r.error).toBeNull();
    expect(r.returnValue).toBe(want);
  });
});

describe('the vector in the trace', () => {
  const r = traceOf('[5,2,8,1,9,3,7,4,10,6]');
  const events = r.trace ?? [];
  it('has cells, the left / right pointers on every event after they exist, and the cells read', () => {
    for (const e of events) {
      const h = e.vars.find((v) => v.name === 'height');
      expect(h?.array?.cells[0]).toEqual(['5', '2', '8', '1', '9', '3', '7', '4', '10', '6']);
      for (const name of ['left', 'right']) {
        const value = e.vars.find((v) => v.name === name)?.value;
        const ptr = h?.array?.pointers.find((p) => p.name === name);
        if (value !== undefined && Number(value) < 10) expect(ptr?.index).toBe(Number(value));
      }
    }
    const compare = events.find((e) => e.code === 'height[left] < height[right]');
    expect(compare?.vars.find((v) => v.name === 'height')?.array?.read).toEqual([
      [0, 0],
      [0, 9],
    ]);
  });
  it('left and right walk toward each other: the range still to check shrinks', () => {
    const frames = events.map((e, k) => traceRows(e, k > 0 ? (events[k - 1] ?? null) : null));
    const pair = convergingPair(frames, 'height');
    expect(pair).toEqual(['left', 'right']);
    const first = frames[5]?.find((x) => x.name === 'height')?.array;
    expect(first && stillToCheck(first, pair)).toEqual([0, 9]);
    expect([...pointerTones(frames, 'height').entries()]).toEqual([
      ['left', 'ink'],
      ['right', 'green'],
    ]);
  });
  it('narrates the compares, the moves and the water', () => {
    const says = events.map((_, k) => narrateArrayEvent(events, k));
    expect(says).toContain('left = 1, right = 9: height[1] = 2 < height[9] = 6, so the left side moves.');
    expect(says).toContain('left = 1: height[1] = 2 < leftMax = 5, so water += 5 − 2 = 3 (water = 3).');
    expect(says).toContain('left = 2, right = 9: height[2] = 8 ≥ height[9] = 6, so the right side moves.');
  });
  it('the tested-now line is the comparison with its numbers', () => {
    const k = events.findIndex((e) => e.code === 'height[left] < height[right]');
    const row = traceRows(events[k] as never, events[k - 1] ?? null).find((x) => x.tested);
    expect(shortTested(row?.value ?? null)).toBe('5 < 6');
    expect(shortTested('1 <= 4 → true')).toBe('1 <= 4');
    expect(shortTested('true')).toBe('true');
  });
});

describe('the scene picker and the scene helpers', () => {
  it('picks the array scene for code that reads an array at a variable index', () => {
    expect(indexesAnArray(TRAP)).toBe(true);
    expect(indexesAnArray('int sum(int ar[], int N){ int s=0; for(int i=0;i<N;i++) s+=ar[i]; return s; }')).toBe(true);
    expect(indexesAnArray('int f(int N){ int c=0; for(int i=0;i<N;i++) c++; return c; }')).toBe(false);
    const r = run(TRAP, { entry: 'trap', args: { height: '[4,2,0,3,2,5]' } });
    expect(shapeOf({ ...r, error: null }, TRAP)).toBe('array');
  });
  it('Bars for heights, or when two elements of one array are compared; Cells otherwise', () => {
    expect(defaultView('height', '')).toBe('bars');
    expect(defaultView('h', '')).toBe('bars');
    expect(defaultView('a', 'if (a[i] > a[j]) swap(a[i], a[j]);')).toBe('bars');
    expect(defaultView('ar', 's += ar[i];')).toBe('cells');
  });
  it('up to 40 cells, then … and the last 3', () => {
    const cells = Array.from({ length: 40 }, (_, k) => String(k));
    const slots = sceneCells({ dims: [50], cells: [cells], read: [], write: [], pointers: [], tail: ['47', '48', '49'] });
    expect(slots).toHaveLength(44);
    expect(slots[40]).toEqual({ kind: 'gap' });
    expect(slots.at(-1)).toEqual({ kind: 'cell', index: 49, value: '49' });
  });
  it('the KEY names the pointers', () => {
    expect(arrayKey(['left', 'right'], true)).toEqual(['cell = one element', '↓ left / ↓ right = the indexes', 'shaded = still to check']);
  });
});
