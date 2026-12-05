// `halving-rows` (docs/LEARN_MODE.md): `while(i > 1){ i = i/2; }` as rows of blocks, one row per
// value of i (N, N/2, …, 1); each halving adds the next row and counts one round.
import type { KindSpec, SceneState } from '../types';

/** N, N/2, N/4, …, 1 (integer division, as in the code). */
export function halvingValues(n: number): number[] {
  const out = [n];
  for (let v = n; v > 1; ) {
    v = Math.trunc(v / 2);
    out.push(v);
  }
  return out;
}

export const halvingRows: KindSpec = {
  kind: 'halving-rows',
  actions: ['start', 'halve'],
  anchors: ['rows', 'counter', /^row:\d+$/],
  checkParams: (p) => {
    const out: string[] = [];
    if (typeof p.n !== 'number' || !Number.isInteger(p.n) || p.n < 1 || p.n > 64) out.push('`n` is a whole number from 1 to 64');
    if (p.var !== undefined && typeof p.var !== 'string') out.push('`var` is the variable name');
    return out;
  },
  initial: (p) => ({ var: (p.var as string | undefined) ?? 'i', n: p.n as number, value: null, prev: null, halvings: 0, shown: 0, check: '', checkResult: null, done: false }),
  apply: (s0, beat) => {
    const s: SceneState = { ...s0 };
    if (beat.do === 'start') {
      s.value = s.n as number;
      s.shown = 1;
      s.check = `${s.value} > 1`;
      s.checkResult = (s.value as number) > 1;
      s.done = !s.checkResult;
    } else if (beat.do === 'halve' && !s.done) {
      if (s.value === null) s.value = s.n as number;
      s.prev = s.value as number;
      s.value = Math.trunc((s.value as number) / 2);
      s.halvings = (s.halvings as number) + 1;
      s.shown = (s.halvings as number) + 1;
      s.check = `${s.value} > 1`;
      s.checkResult = (s.value as number) > 1;
      s.done = !s.checkResult;
    }
    return s;
  },
};
