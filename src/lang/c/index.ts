// The C front end (docs/LANGUAGES.md "C front end"): C source → IR. It shares the C-family parser
// with C++ (C is close to a subset of what the playground supports) with C's own rules: char and
// 'x' literals, printf / scanf (the interpreter formats like gcc), `&x` for scanf, bool only with
// <stdbool.h>, and C's error messages for C++ features (cout, cin, using namespace, references,
// vector). Integer division truncates and ints wrap (with a warning), like gcc.

import { syntaxError } from '../../playground/errors';
import { parseCFamily, type Dialect } from '../cpp/parser';
import type { Program } from '../ir';

/** Headers the playground's C accepts. */
export const C_HEADERS = new Set(['stdio.h', 'stdbool.h', 'math.h', 'limits.h', 'stdlib.h']);

const CPP_HEADERS = new Set(['iostream', 'bits/stdc++.h', 'vector', 'string', 'algorithm', 'cmath', 'climits', 'cstdio', 'map', 'set', 'unordered_map']);

export function parseC(source: string): Program {
  let stdbool = false;
  source.split('\n').forEach((text, k) => {
    const m = /^\s*#\s*include\s*[<"]([^>"]+)[>"]/.exec(text);
    if (!m) return;
    const header = (m[1] as string).trim();
    const col = text.indexOf('#') + 1;
    if (header === 'stdbool.h') stdbool = true;
    if (C_HEADERS.has(header)) return;
    if (CPP_HEADERS.has(header)) throw syntaxError(k + 1, col, `\`<${header}>\` is a C++ header. In C, use \`#include <stdio.h>\` (printf, scanf).`);
    throw syntaxError(k + 1, col, `\`<${header}>\` is not supported in the playground's C yet (supported: ${[...C_HEADERS].map((h) => `<${h}>`).join(', ')}).`);
  });
  const dialect: Dialect = { lang: 'c', sem: { div: 'trunc', overflow: 'wrap' }, chars: true, boolAllowed: stdbool };
  return parseCFamily(source, dialect);
}
