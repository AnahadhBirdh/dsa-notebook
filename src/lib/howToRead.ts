// "How to read it" (docs/UI_V2_4_ALL.md section 2): 1–3 short lines in the top-left corner of every
// animated scene, saying what a row, a cube, a tile or a number means. A diagram's own optional
// `key` wins; otherwise the default for its type. Guide text, not the notes.
import type { Diagram, LoopRunDiagram } from '../types/lesson';

const fill = (lines: string[], vars: Record<string, string>) => lines.map((l) => l.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m));

const DEFAULTS: Record<string, string[]> = {
  'loop-run': ['one tile = one value of {var}', 'the cube = {var} now'],
  'loop-run-nested': ['one row = one value of {outer}', 'one cube = one round of the inner loop'],
  'code-run': ['one box = one variable', 'the top box = the function running now'],
  'factor-scan': ['a green tile = a factor'],
  'factor-columns': ['one column = the factors of one number'],
  'factor-pairs': ['an arc joins two partners'],
  'space-tally': ['one cell = 4 bytes', 'red = input / output, blue = auxiliary'],
  'tle-check': ['tray = 1 second'],
  'time-compare': ['tray = 1 second'],
  stack: ['the top plate is the last one in'],
  'graph-fire': ['a red halo = blasted'],
};

/** The key lines for this diagram (empty: none). */
export function howToRead(d: Diagram | undefined): string[] {
  if (!d) return [];
  const own = (d as { key?: unknown }).key;
  if (Array.isArray(own)) return own.filter((x): x is string => typeof x === 'string').slice(0, 3);
  if (d.type === 'loop-run') {
    const lr = d as LoopRunDiagram;
    const loop = lr.loops[0];
    if (!loop) return [];
    if (loop.body) return fill(DEFAULTS['loop-run-nested'] as string[], { outer: loop.var });
    return fill(DEFAULTS['loop-run'] as string[], { var: loop.var });
  }
  return DEFAULTS[d.type] ?? [];
}
