// `grid-fill` (docs/LEARN_MODE.md): a nested loop as a rows × cols grid of cells labelled `i,j`;
// each inner iteration fills the next cell, row by row.
import type { KindSpec, SceneState } from '../types';

export const gridFill: KindSpec = {
  kind: 'grid-fill',
  actions: ['fill', 'fillRow'],
  anchors: ['grid', 'counter', /^row:\d+$/],
  checkParams: (p) => {
    const out: string[] = [];
    for (const k of ['rows', 'cols'] as const) if (typeof p[k] !== 'number' || !Number.isInteger(p[k]) || (p[k] as number) < 1 || (p[k] as number) > 8) out.push(`\`${k}\` is a whole number from 1 to 8`);
    return out;
  },
  initial: (p) => ({ rows: p.rows as number, cols: p.cols as number, total: (p.rows as number) * (p.cols as number), filled: 0, i: null, j: null, rowDone: false, done: false }),
  apply: (s0, beat) => {
    const s: SceneState = { ...s0 };
    const cols = s.cols as number;
    const fillOne = () => {
      if ((s.filled as number) >= (s.total as number)) return;
      s.filled = (s.filled as number) + 1;
      const k = (s.filled as number) - 1;
      s.i = Math.floor(k / cols) + 1;
      s.j = (k % cols) + 1;
      s.rowDone = s.j === cols;
      s.done = s.filled === s.total;
    };
    if (beat.do === 'fill') fillOne();
    else if (beat.do === 'fillRow') {
      fillOne();
      while (!s.rowDone && !s.done) fillOne();
    }
    return s;
  },
};
