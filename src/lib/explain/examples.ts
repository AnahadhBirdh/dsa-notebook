// The Examples menu on #/explain: the programs of tests/explain-fixtures.json, named in plain
// words (docs/EXPLAIN_MY_CODE.md "Where it appears"). Their code and inputs come from that file.

import fixtures from '../../../tests/explain-fixtures.json';

export interface ExplainExample {
  id: string;
  name: string;
  code: string;
  entry: string;
  args: Record<string, string>;
}

export const EXAMPLE_NAMES: Record<string, string> = {
  'ex-triangle': 'Triangle nested loop',
  'ex-square': 'Square nested loop',
  'ex-halving': 'Halving loop',
  'ex-doubling': 'Doubling loop',
  'ex-sqrt': 'Count factors in √N',
  'ex-factors': 'Count factors (1 to N)',
  'ex-never-reset': 'Inner loop never reset',
  'ex-const': 'Sum of the first 4 elements',
  'ex-search': 'Search an array',
  'ex-max': 'Largest element',
  'ex-rec-sum': 'Recursive sum',
  'ex-infinite': 'A loop that never ends',
  'ex-xor': 'A loop up to 2^N (XOR!)',
  'ex-overflow': 'A sum that overflows int',
  'ex-two-sum': 'Two Sum (LeetCode, unordered_map)',
  'ex-find-duplicates': 'Find duplicates (unordered_set)',
  'ex-erase-front': 'erase at the front in a loop (trap)',
  'ex-pass-by-value': 'Recursion that copies the vector (trap)',
};

const argText = (v: unknown): string => (Array.isArray(v) ? v.join(', ') : String(v));

export const EXAMPLES: readonly ExplainExample[] = fixtures.fixtures.map((f) => ({
  id: f.id,
  name: EXAMPLE_NAMES[f.id] ?? f.id,
  code: f.code,
  entry: f.entry,
  args: Object.fromEntries(Object.entries(f.args).map(([k, v]) => [k, argText(v)])),
}));
