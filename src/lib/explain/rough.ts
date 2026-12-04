// "Explain my code" for code the playground can't run yet (vectors, strings…): no syntax tree, so
// no animation. A rough code map from the lines themselves (loops, ifs, returns, with their line
// ranges from the braces) and an honest message (docs/EXPLAIN_MY_CODE.md "Limits and honesty").

import { linesText, type CodePart } from './codeMap';

/** "Not supported in the playground yet: vectors" → "I can't animate this yet: vectors come in a later version of the playground." */
export function unsupportedMessage(errorMessage: string): string {
  const what = /Not supported in the playground yet: (.+?)\.?$/.exec(errorMessage)?.[1]?.trim() ?? 'this feature';
  return `I can't animate this yet: ${what} come${/s\b|\)$/.test(what) ? '' : 's'} in a later version of the playground.`;
}

/** The line where the block that starts on `from` (0-based) ends, by counting braces. */
export function blockEnd(lines: readonly string[], from: number): number {
  let depth = 0;
  let opened = false;
  for (let k = from; k < lines.length; k++) {
    const text = (lines[k] ?? '').replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\/\/.*$/g, '');
    for (const ch of text) {
      if (ch === '{') {
        depth++;
        opened = true;
      } else if (ch === '}') depth--;
    }
    if (opened && depth <= 0) return k;
    if (!opened && k > from && text.trim() !== '') return k; // a one-statement body without braces
    if (!opened && /;\s*$/.test(text) && k === from && !/^\s*(for|while)\s*\(.*\)\s*$/.test(text)) return k;
  }
  return lines.length - 1;
}

export function roughCodeMap(source: string): CodePart[] {
  const lines = source.split('\n');
  const flat: CodePart[] = [];
  lines.forEach((raw, k) => {
    const line = raw.trim();
    const n = k + 1;
    const loop = /^(for|while)\s*\((.*)\)\s*\{?\s*$/.exec(line) ?? /^(for|while)\s*\((.*)\)/.exec(line);
    if (loop) {
      const end = blockEnd(lines, k) + 1;
      flat.push({ id: `r${n}`, kind: 'loop', from: n, to: end, title: 'Loop', text: `${linesText(n, end)}: loop \`${line.replace(/\s*\{\s*$/, '')}\``, children: [] });
      return;
    }
    const cond = /^(?:\}\s*)?(?:else\s+)?if\s*\((.*)\)/.exec(line);
    if (cond) {
      const end = blockEnd(lines, k) + 1;
      flat.push({ id: `r${n}`, kind: 'if', from: n, to: end, title: 'Check', text: `${linesText(n, end)}: only when \`${(cond[1] ?? '').trim()}\``, children: [] });
      return;
    }
    const ret = /^return\b\s*(.*?);?\s*$/.exec(line);
    if (ret) flat.push({ id: `r${n}`, kind: 'return', from: n, to: n, title: 'Return', text: ret[1] ? `Line ${n}: returns \`${ret[1]}\`` : `Line ${n}: returns`, children: [] });
  });
  // nest each part inside the closest part that contains it
  const roots: CodePart[] = [];
  const stack: CodePart[] = [];
  for (const p of flat) {
    while (stack.length && (stack.at(-1) as CodePart).to < p.from) stack.pop();
    const parent = stack.at(-1);
    if (parent && p.to <= parent.to) parent.children.push(p);
    else roots.push(p);
    if (p.kind !== 'return') stack.push(p);
  }
  return roots;
}
