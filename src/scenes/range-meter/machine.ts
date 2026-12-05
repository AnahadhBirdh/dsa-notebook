// `range-meter` (docs/LEARN_MODE.md): constraints decide the data type. An array sketch, a sum
// gauge, an int box and a long long box, and an odometer that shows int wrap-around. Sums are BigInt.

import type { KindSpec, SceneState } from '../types';

export const INT_MAX = 2147483647n;
export const INT_MIN = -2147483648n;
export const LONG_MAX = 9223372036854775807n;
export const LONG_MIN = -9223372036854775808n;

const big = (x: unknown) => BigInt(x as number);
const pair = (x: unknown): [bigint, bigint] => {
  const a = x as number[];
  return [big(a[0]), big(a[1])];
};

export const rangeMeter: KindSpec = {
  kind: 'range-meter',
  actions: ['smallest', 'largest', 'tryType', 'addValue'],
  anchors: ['array', 'sum', 'int', 'long', 'odometer'],
  checkParams: (p) => {
    const out: string[] = [];
    for (const k of ['n', 'value']) {
      const v = p[k];
      if (!Array.isArray(v) || v.length !== 2 || !v.every((x) => typeof x === 'number') || (v[0] as number) > (v[1] as number)) out.push(`\`${k}\` is [min, max]`);
    }
    if (p.values !== undefined && (!Array.isArray(p.values) || !(p.values as unknown[]).every((x) => typeof x === 'number'))) out.push('`values` is a list of numbers');
    return out;
  },
  initial: () => ({ arrayLen: 0, fill: null, sum: null, min: null, max: null, intMax: INT_MAX, longMax: LONG_MAX, fits: null, odometer: 0, trueSum: 0n, added: 0, type: null }),
  apply: (s0, beat, p) => {
    const s: SceneState = { ...s0 };
    const [nMin, nMax] = pair(p.n);
    const [vMin, vMax] = pair(p.value);
    switch (beat.do) {
      case 'smallest': {
        // the smallest value; with negative values the longest array is the smallest sum
        const len = vMin < 0n ? nMax : nMin;
        s.arrayLen = len;
        s.fill = vMin;
        s.sum = len * vMin;
        s.min = s.sum;
        break;
      }
      case 'largest': {
        const len = vMax > 0n ? nMax : nMin;
        s.arrayLen = len;
        s.fill = vMax;
        s.sum = len * vMax;
        s.max = s.sum;
        break;
      }
      case 'tryType': {
        const type = String((beat.args ?? {}).type);
        const [lo, hi] = type === 'int' ? [INT_MIN, INT_MAX] : [LONG_MIN, LONG_MAX];
        const tested = [s.min, s.max, s.sum].filter((x): x is bigint => typeof x === 'bigint');
        s.type = type;
        s.fits = tested.every((x) => x >= lo && x <= hi) ? 'fits' : 'does not fit';
        break;
      }
      case 'addValue': {
        const values = (p.values as number[] | undefined) ?? [];
        const k = s.added as number;
        if (k >= values.length) break;
        const v = big(values[k]);
        s.trueSum = (s.trueSum as bigint) + v;
        s.sum = s.trueSum;
        s.odometer = BigInt.asIntN(32, big(s.odometer) + v);
        s.added = k + 1;
        break;
      }
      default:
        break;
    }
    return s;
  },
};
