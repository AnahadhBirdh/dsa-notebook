// A small, SAFE Markdown parser for the assistant's answers (docs/AI_ASSISTANT.md, "The Ask panel").
// It returns a tree of plain data that React renders as text: raw HTML in an answer is never
// interpreted, it simply shows as text.
//
// Blocks:  paragraphs, "# headings", "- / 1." lists, ``` code blocks ```
// Inline:  `code`, **bold**, *italic*, and "(Class X · step Y)" step references
// Maths:   simple LaTeX the model may write ($N$, $\sqrt{N}$, $i \times i \le N$) becomes plain text
//          (N, √N, i × i ≤ N); anything else in $…$ is shown without the $ signs.
// "i*i <= N" is NOT italic: a * between two letters or digits is multiplication.

import { STEP_REF_PATTERN } from './assistantContext.js';

export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'bold'; children: Inline[] }
  | { kind: 'italic'; children: Inline[] }
  | { kind: 'ref'; classNumber: number; stepNumber: number; text: string };

export type Block =
  | { kind: 'paragraph'; inlines: Inline[] }
  | { kind: 'heading'; inlines: Inline[] }
  | { kind: 'list'; ordered: boolean; items: Inline[][] }
  | { kind: 'code'; language: string; content: string };

const INLINE = new RegExp(
  [
    '(`+)([^`]|[^`][\\s\\S]*?[^`])\\1', // `code`
    '\\*\\*(?=\\S)([\\s\\S]*?\\S)\\*\\*', // **bold**
    '(?<![\\p{L}\\p{N}*])\\*(?=[^\\s*])([^*\\n]*?[^\\s*])\\*(?![\\p{L}\\p{N}*])', // *italic*
    STEP_REF_PATTERN.source, // (Class 1 · step 20)
    '\\$(?=\\S)([^$\\n]{1,80}?)(?<=\\S)\\$', // $math$
  ].join('|'),
  'giu',
);

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const pushText = (t: string) => {
    if (!t) return;
    const last = out.at(-1);
    if (last?.kind === 'text') last.text += t;
    else out.push({ kind: 'text', text: t });
  };
  let at = 0;
  for (const m of text.matchAll(INLINE)) {
    pushText(text.slice(at, m.index));
    if (m[2] !== undefined) out.push({ kind: 'code', text: m[2].trim() || m[2] });
    else if (m[3] !== undefined) out.push({ kind: 'bold', children: parseInline(m[3]) });
    else if (m[4] !== undefined) out.push({ kind: 'italic', children: parseInline(m[4]) });
    else if (m[7] !== undefined) pushText(latexToText(m[7]));
    else out.push({ kind: 'ref', classNumber: Number(m[5]), stepNumber: Number(m[6]), text: m[0] });
    at = m.index + m[0].length;
  }
  pushText(text.slice(at));
  return out;
}

const LATEX_SYMBOLS: Record<string, string> = {
  times: '×', cdot: '·', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈',
  to: '→', rightarrow: '→', infty: '∞', log: 'log', ldots: '…', dots: '…', lfloor: '⌊', rfloor: '⌋',
};

/** Simple LaTeX → plain text: \sqrt{N} → √N, \times → ×, \le → ≤, \frac{a}{b} → a/b, braces removed. */
export function latexToText(latex: string): string {
  let out = latex;
  out = out.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '$1/$2');
  out = out.replace(/\\sqrt\{([^{}]*)\}/g, (_, x: string) => (/^\w+$/.test(x) ? `√${x}` : `√(${x})`));
  out = out.replace(/\\text\{([^{}]*)\}/g, '$1');
  out = out.replace(/\\([a-zA-Z]+)/g, (_, name: string) => LATEX_SYMBOLS[name] ?? name);
  return out.replace(/[{}]/g, '');
}

const FENCE = /^\s*```\s*([\w+#-]*)\s*$/;
const LIST_ITEM = /^\s*(?:([-*+•])|(\d+)[.)])\s+(.*)$/;
const HEADING = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/;

export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;

  const flush = () => {
    if (paragraph.length > 0) blocks.push({ kind: 'paragraph', inlines: parseInline(paragraph.join('\n')) });
    if (list) blocks.push({ kind: 'list', ordered: list.ordered, items: list.items.map(parseInline) });
    paragraph = [];
    list = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string;
    const fence = FENCE.exec(line);
    if (fence) {
      flush();
      const body: string[] = [];
      for (i++; i < lines.length && !FENCE.test(lines[i] as string); i++) body.push(lines[i] as string);
      blocks.push({ kind: 'code', language: (fence[1] ?? '').toLowerCase(), content: body.join('\n') });
      continue;
    }
    if (line.trim() === '') {
      flush();
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      flush();
      blocks.push({ kind: 'heading', inlines: parseInline(heading[1] ?? '') });
      continue;
    }
    const item = LIST_ITEM.exec(line);
    if (item) {
      const ordered = item[2] !== undefined;
      if (paragraph.length > 0 || (list && list.ordered !== ordered)) flush();
      list ??= { ordered, items: [] };
      list.items.push(item[3] ?? '');
      continue;
    }
    if (list && /^\s+\S/.test(line)) {
      // An indented line continues the last list item.
      list.items[list.items.length - 1] += `\n${line.trim()}`;
      continue;
    }
    if (list) flush();
    paragraph.push(line);
  }
  flush();
  return blocks;
}
