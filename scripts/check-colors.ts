// Colour check (docs/UI_V2.md section 9): every page uses the tokens. A raw hex colour (#7c6cf0)
// anywhere in src/ outside src/styles/tokens.css and the scene palettes (src/scenes/**/palette.ts)
// fails `npm run lint`. Comments are ignored; lesson / learn content files are not code.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(process.cwd(), 'src');
const ALLOWED = [/^styles\/tokens\.css$/, /^scenes\/.*palette\.ts$/];
const HEX = /(?<![\w&/#-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g;

function* walk(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* walk(path);
    else if (/\.(css|ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) yield path;
  }
}

/** Blanks out comments (keeping line numbers). */
const stripComments = (src: string) =>
  src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:"'`])\/\/.*$/gm, (m, a: string) => a + ' '.repeat(m.length - a.length));

const problems: string[] = [];
for (const file of walk(ROOT)) {
  const rel = relative(ROOT, file).split('\\').join('/');
  if (ALLOWED.some((re) => re.test(rel))) continue;
  const lines = stripComments(readFileSync(file, 'utf8')).split('\n');
  lines.forEach((line, i) => {
    for (const m of line.matchAll(HEX)) problems.push(`src/${rel}:${i + 1}: raw colour ${m[0]} (use a token from src/styles/tokens.css)`);
  });
}

if (problems.length) {
  process.stderr.write(`${problems.join('\n')}\n\nColour check: ${problems.length} raw hex colour(s) outside tokens.css\n`);
  process.exit(1);
}
process.stdout.write('Colour check: no raw hex colours outside tokens.css and scene palettes\n');
