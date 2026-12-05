// `memory` (docs/LEARN_MODE.md): RAM as rows of 4-byte cells; each variable takes its cells in a
// zone coloured like the notes: input and output red, extra (auxiliary) blue. Same item fields as
// `space-tally`, so the two always agree.

import { evaluate, parseMath } from '../../lib/mathExpr';
import type { KindSpec, SceneState } from '../types';

export interface MemoryItem {
  name: string;
  decl: string;
  bytes: string;
  kind: 'input' | 'output' | 'aux';
  line?: number;
}

const ZONES = ['input', 'output', 'aux'] as const;

/** Bytes of every item at N, and the zone totals of the allocated ones. */
function recount(s: SceneState, items: MemoryItem[], n: number): void {
  s.n = n;
  for (const it of items) s[`bytes:${it.name}`] = Math.round(evaluate(it.bytes, n));
  const allocated = s.allocated as string[];
  for (const z of ZONES) s[z] = items.filter((it) => it.kind === z && allocated.includes(it.name)).reduce((sum, it) => sum + (s[`bytes:${it.name}`] as number), 0);
  s.total = (s.input as number) + (s.output as number) + (s.aux as number);
}

export const memory: KindSpec = {
  kind: 'memory',
  actions: ['alloc', 'setN', 'sum'],
  anchors: ['input', 'output', 'aux', 'dial', 'total', /^item:.+$/],
  checkParams: (p) => {
    const out: string[] = [];
    if (typeof p.n !== 'number') out.push('`n` is a number');
    const items = p.items as MemoryItem[] | undefined;
    if (!Array.isArray(items) || items.length === 0) out.push('`items` lists the variables');
    else
      items.forEach((it, k) => {
        if (typeof it.name !== 'string' || typeof it.decl !== 'string') out.push(`items[${k}] needs name and decl`);
        if (!ZONES.includes(it.kind)) out.push(`items[${k}].kind is input, output or aux`);
        try {
          parseMath(String(it.bytes));
        } catch (e) {
          out.push(`items[${k}].bytes: ${(e as Error).message}`);
        }
      });
    return out;
  },
  initial: (p) => {
    const s: SceneState = { allocated: [], auxBigO: (p.auxBigO as string | undefined) ?? '' };
    recount(s, p.items as MemoryItem[], p.n as number);
    return s;
  },
  apply: (s0, beat, p) => {
    const s: SceneState = { ...s0, allocated: [...(s0.allocated as string[])] };
    const items = p.items as MemoryItem[];
    const args = beat.args ?? {};
    if (beat.do === 'alloc') {
      const name = String(args.name);
      if (!(s.allocated as string[]).includes(name)) (s.allocated as string[]).push(name);
      recount(s, items, s.n as number);
    } else if (beat.do === 'setN') recount(s, items, Number(args.n));
    return s;
  },
};
