// "Format" in the Playground (docs/PAGES_V2_5.md section 1): re-indents C / C++ by its braces (4
// spaces a level), trims trailing spaces and keeps at most one blank line in a row. It never changes
// what the code does: only the white space at the start and end of lines.

export function formatCode(code: string): string {
  const out: string[] = [];
  let depth = 0;
  let blank = 0;
  for (const raw of code.replace(/\t/g, '    ').split('\n')) {
    const line = raw.trim();
    if (line === '') {
      blank++;
      if (blank <= 1 && out.length > 0) out.push('');
      continue;
    }
    blank = 0;
    // braces inside strings, chars and comments do not count
    const plain = line.replace(/"(\\.|[^"\\])*"|'(\\.|[^'\\])*'/g, '""').replace(/\/\/.*$/, '');
    const opens = (plain.match(/\{/g) ?? []).length;
    const closes = (plain.match(/\}/g) ?? []).length;
    const leading = /^\}+/.exec(plain)?.[0].length ?? 0;
    const level = Math.max(0, depth - leading);
    out.push(`${'    '.repeat(level)}${line}`);
    depth = Math.max(0, depth + opens - closes);
  }
  while (out.length && out[out.length - 1] === '') out.pop();
  return `${out.join('\n')}\n`;
}
