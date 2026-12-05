// `race` (docs/LEARN_MODE.md): two or three loops race in lanes; one counts to a fixed number, the
// other grows with N. An N dial above.

import { evaluate, parseMath } from '../../lib/mathExpr';
import type { KindSpec, SceneState } from '../types';

type Lane = { label: string; expr: string };

function counts(s: SceneState, lanes: Lane[], n: number): void {
  s.n = n;
  lanes.forEach((l, k) => {
    s[`count:${k}`] = Math.round(evaluate(l.expr, n));
  });
  const a = s['count:0'] as number;
  const b = s['count:1'] as number;
  s.ratio = a ? Math.round(b / a) : 0;
}

export const race: KindSpec = {
  kind: 'race',
  actions: ['setN', 'run'],
  anchors: ['dial', /^lane:[0-2]$/],
  checkParams: (p) => {
    const out: string[] = [];
    const lanes = p.lanes as Lane[] | undefined;
    if (!Array.isArray(lanes) || lanes.length < 2 || lanes.length > 3) out.push('`lanes` has 2 or 3 lanes');
    else
      lanes.forEach((l, k) => {
        if (typeof l.label !== 'string') out.push(`lanes[${k}].label is text`);
        try {
          parseMath(String(l.expr));
        } catch (e) {
          out.push(`lanes[${k}].expr: ${(e as Error).message}`);
        }
      });
    if (!Array.isArray(p.ns) || !(p.ns as unknown[]).every((x) => typeof x === 'number')) out.push('`ns` is a list of numbers');
    return out;
  },
  initial: (p) => {
    const lanes = p.lanes as Lane[];
    const s: SceneState = {};
    lanes.forEach((l, k) => {
      s[`label:${k}`] = l.label;
    });
    counts(s, lanes, (p.ns as number[])[0] ?? 1);
    return s;
  },
  apply: (s0, beat, p) => {
    const s: SceneState = { ...s0 };
    if (beat.do === 'setN') counts(s, p.lanes as Lane[], Number((beat.args ?? {}).n));
    return s;
  },
};
