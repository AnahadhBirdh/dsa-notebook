// Theory pages (docs/LEARN_MODE.md "Theory pages"): our own small Markdown reader. It turns a page
// into blocks the app renders with React (never raw HTML from the file):
//   front matter (id, title, classes, prerequisites, next, readingMinutes)
//   ## / ### headings, paragraphs, - and 1. lists, > quotes, | tables |, ``` code ``` (```c run /
//   ```cpp run with a following <!-- expect: … -->), and the directives
//   ::notes{lesson="…" step="…"}, ::scene{…}, ::playground{…}, :::check … :::, :::note … :::
// Inline: **bold**, `code`, [text](link). Math is plain Unicode (10⁸, N², log₂N).

export interface ConceptMeta {
  id: string;
  title: string;
  classes: string[];
  prerequisites: string[];
  next: string[];
  readingMinutes: number | 'auto';
}

export interface CheckBlock {
  q: string;
  options: string[];
  correct: number;
  why: string;
}

export type ConceptBlock =
  | { kind: 'heading'; level: 2 | 3; text: string; id: string }
  | { kind: 'para'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'quote'; text: string }
  | { kind: 'table'; head: string[]; rows: string[][] }
  | { kind: 'code'; lang: string; run: boolean; code: string; expect: string | null }
  | { kind: 'notes' | 'scene' | 'playground'; lesson: string; step: string }
  | { kind: 'check'; check: CheckBlock | null; raw: string; error: string | null }
  | { kind: 'note'; text: string };

export interface ConceptPage {
  meta: ConceptMeta;
  blocks: ConceptBlock[];
  /** Words in the page (for the reading time: words / 200, rounded up). */
  words: number;
  minutes: number;
  /** Problems found while reading (bad front matter, a broken check). */
  errors: string[];
}

export const SECTIONS = [
  'In one line',
  'What it is',
  'Why it exists',
  'The idea (analogy)',
  'How it works inside',
  'Worked examples',
  'Common mistakes',
  'In exams and interviews',
  'Recap',
  'Check yourself',
  'Connected ideas',
] as const;

export const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '');

const list = (v: string) =>
  v
    .replace(/^\[|\]$/g, '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

function frontMatter(lines: string[], errors: string[]): { meta: ConceptMeta; rest: string[] } {
  const empty: ConceptMeta = { id: '', title: '', classes: [], prerequisites: [], next: [], readingMinutes: 'auto' };
  if (lines[0]?.trim() !== '---') {
    errors.push('the page must start with front matter (---)');
    return { meta: empty, rest: lines };
  }
  const end = lines.indexOf('---', 1);
  if (end < 0) {
    errors.push('the front matter is never closed (---)');
    return { meta: empty, rest: lines };
  }
  const meta = { ...empty };
  for (const line of lines.slice(1, end)) {
    const m = /^(\w+):\s*(.*)$/.exec(line.trim());
    if (!m) continue;
    const [, key, value] = m as unknown as [string, string, string];
    if (key === 'id' || key === 'title') meta[key] = value.trim();
    else if (key === 'classes' || key === 'prerequisites' || key === 'next') meta[key] = list(value);
    else if (key === 'readingMinutes') meta.readingMinutes = value.trim() === 'auto' ? 'auto' : Number(value);
  }
  for (const key of ['id', 'title'] as const) if (!meta[key]) errors.push(`front matter: \`${key}\` is missing`);
  if (meta.classes.length === 0) errors.push('front matter: `classes` is missing');
  return { meta, rest: lines.slice(end + 1) };
}

/** `key="value" key2="value2"` → { key: value } */
const attrs = (text: string) => Object.fromEntries([...text.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1] as string, m[2] as string]));

function parseCheck(raw: string): { check: CheckBlock | null; error: string | null } {
  const get = (key: string) => new RegExp(`^${key}:\\s*(.*)$`, 'm').exec(raw)?.[1]?.trim() ?? null;
  const q = get('q');
  const why = get('why');
  const correct = Number(get('correct'));
  let options: string[] = [];
  try {
    const o: unknown = JSON.parse(get('options') ?? '[]');
    if (Array.isArray(o) && o.every((x) => typeof x === 'string')) options = o as string[];
  } catch {
    return { check: null, error: 'options must be a list in [ ] with quoted texts' };
  }
  if (!q || !why) return { check: null, error: 'a check needs q and why' };
  if (options.length < 2) return { check: null, error: 'a check needs at least 2 options' };
  if (!Number.isInteger(correct) || correct < 0 || correct >= options.length) return { check: null, error: `correct ${String(get('correct'))} is not an option` };
  return { check: { q, options, correct, why }, error: null };
}

export function parseConcept(source: string): ConceptPage {
  const errors: string[] = [];
  const { meta, rest } = frontMatter(source.replace(/\r\n/g, '\n').split('\n'), errors);
  const blocks: ConceptBlock[] = [];
  let i = 0;
  const lines = rest;
  const isBlank = (l: string | undefined) => l === undefined || l.trim() === '';
  while (i < lines.length) {
    const line = lines[i] as string;
    if (isBlank(line)) {
      i++;
      continue;
    }
    // headings
    const h = /^(#{2,3})\s+(.*)$/.exec(line);
    if (h) {
      const text = (h[2] as string).trim();
      blocks.push({ kind: 'heading', level: h[1] === '##' ? 2 : 3, text, id: slug(text) });
      i++;
      continue;
    }
    // directives
    const d = /^::(notes|scene|playground)\{(.*)\}\s*$/.exec(line);
    if (d) {
      const a = attrs(d[2] as string);
      blocks.push({ kind: d[1] as 'notes' | 'scene' | 'playground', lesson: a.lesson ?? '', step: a.step ?? '' });
      i++;
      continue;
    }
    const c = /^:::(check|note)\s*$/.exec(line);
    if (c) {
      const body: string[] = [];
      i++;
      while (i < lines.length && (lines[i] as string).trim() !== ':::') body.push(lines[i++] as string);
      i++;
      const raw = body.join('\n');
      if (c[1] === 'check') blocks.push({ kind: 'check', raw, ...parseCheck(raw) });
      else blocks.push({ kind: 'note', text: body.join(' ').trim() });
      continue;
    }
    // code
    const f = /^```(\w*)(\s+run)?\s*$/.exec(line);
    if (f) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !(lines[i] as string).startsWith('```')) body.push(lines[i++] as string);
      i++;
      const run = Boolean(f[2]);
      let expect: string | null = null;
      // `<!-- expect: … -->` right after a run block (blank lines allowed)
      let j = i;
      while (j < lines.length && isBlank(lines[j])) j++;
      const e = /^<!--\s*expect:\s*(.*?)\s*-->\s*$/.exec(lines[j] ?? '');
      if (e) {
        expect = e[1] as string;
        i = j + 1;
      }
      if (run && expect === null) errors.push(`a \`${f[1] ?? ''} run\` code block has no <!-- expect: … --> line after it`);
      blocks.push({ kind: 'code', lang: f[1] ?? '', run, code: body.join('\n'), expect });
      continue;
    }
    if (/^<!--/.test(line)) {
      i++;
      continue; // a stray comment: never shown
    }
    // tables
    if (/^\|.*\|\s*$/.test(line)) {
      const rows: string[][] = [];
      while (i < lines.length && /^\|.*\|\s*$/.test(lines[i] as string)) {
        const cells = (lines[i] as string).trim().slice(1, -1).split('|').map((x) => x.trim());
        if (!cells.every((x) => /^:?-{2,}:?$/.test(x))) rows.push(cells);
        i++;
      }
      blocks.push({ kind: 'table', head: rows[0] ?? [], rows: rows.slice(1) });
      continue;
    }
    // quotes
    if (/^>\s?/.test(line)) {
      const body: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i] as string)) body.push((lines[i++] as string).replace(/^>\s?/, ''));
      blocks.push({ kind: 'quote', text: body.join(' ').trim() });
      continue;
    }
    // lists (an indented line continues the item)
    const li = /^(\s*)(-|\d+\.)\s+(.*)$/.exec(line);
    if (li) {
      const ordered = li[2] !== '-';
      const items: string[] = [];
      while (i < lines.length) {
        const l = lines[i] as string;
        const m = /^(-|\d+\.)\s+(.*)$/.exec(l);
        if (m && (m[1] === '-') === !ordered) items.push(m[2] as string);
        else if (/^\s{2,}\S/.test(l) && items.length) items[items.length - 1] += ` ${l.trim()}`;
        else break;
        i++;
      }
      blocks.push({ kind: 'list', ordered, items });
      continue;
    }
    // a paragraph: lines until a blank line or another block
    const body: string[] = [];
    while (i < lines.length && !isBlank(lines[i]) && !/^(#{2,3}\s|::|```|\||>|(-|\d+\.)\s)/.test(lines[i] as string)) body.push((lines[i++] as string).trim());
    if (body.length === 0) {
      body.push(line.trim());
      i++;
    }
    blocks.push({ kind: 'para', text: body.join(' ') });
  }
  const text = blocks.map((b) => ('text' in b ? b.text : b.kind === 'list' ? b.items.join(' ') : b.kind === 'table' ? [...b.head, ...b.rows.flat()].join(' ') : b.kind === 'check' ? (b.check?.q ?? '') : '')).join(' ');
  const words = text.split(/\s+/).filter(Boolean).length;
  const minutes = meta.readingMinutes === 'auto' ? Math.max(1, Math.ceil(words / 200)) : meta.readingMinutes;
  return { meta, blocks, words, minutes, errors };
}

/** Inline pieces of a text: **bold**, `code`, [text](link), plain text. */
export type Inline = { kind: 'text' | 'bold' | 'code'; text: string } | { kind: 'link'; text: string; href: string };

export function inline(text: string): Inline[] {
  const out: Inline[] = [];
  const re = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if ((m.index ?? 0) > last) out.push({ kind: 'text', text: text.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ kind: 'bold', text: m[1] });
    else if (m[2] !== undefined) out.push({ kind: 'code', text: m[2] });
    else out.push({ kind: 'link', text: m[3] as string, href: m[4] as string });
    last = (m.index ?? 0) + m[0].length;
  }
  if (last < text.length) out.push({ kind: 'text', text: text.slice(last) });
  return out;
}
