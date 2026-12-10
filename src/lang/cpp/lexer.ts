// The playground's lexer: C++ source → tokens, each with its line, column and character offsets.
// `#include …` lines and comments are skipped. `#define NAME value` (a constant, like `#define N 4`)
// is kept: each later NAME is read as its value, so errors and the code view still point at NAME.

import { syntaxError } from '../../playground/errors';

export type TokenKind = 'number' | 'string' | 'ident' | 'keyword' | 'op' | 'eof';

export interface Token {
  kind: TokenKind;
  text: string;
  /** For numbers: the value text without a suffix; `isFloat` for decimals; `long` for an LL suffix. */
  isFloat?: boolean;
  long?: boolean;
  /** A character literal 'a': its code. */
  char?: boolean;
  charCode?: number;
  /** For strings: the decoded value. */
  value?: string;
  line: number;
  col: number;
  start: number;
  end: number;
}

export const KEYWORDS = new Set([
  'int', 'long', 'bool', 'double', 'void', 'const', 'if', 'else', 'for', 'while', 'do', 'break', 'continue', 'return',
  'true', 'false', 'using', 'namespace',
  // not supported, but recognised so the message is clear
  'char', 'float', 'unsigned', 'short', 'auto', 'string', 'vector', 'struct', 'class', 'switch', 'case', 'new', 'delete',
  'template', 'typedef',
]);

// Longest first, so "<<=" wins over "<<" and "<".
const OPS = [
  '<<=', '>>=', '::', '->', '++', '--', '+=', '-=', '*=', '/=', '%=', '^=', '&=', '|=', '<=', '>=', '==', '!=', '&&', '||', '<<', '>>',
  '+', '-', '*', '/', '%', '<', '>', '=', '!', '?', ':', '(', ')', '{', '}', '[', ']', ',', ';', '&', '|', '^', '~', '.',
];

export function lex(src: string, options: { chars?: boolean; macros?: Map<string, Token[]> } = {}): Token[] {
  const tokens: Token[] = [];
  const macros = options.macros ?? new Map<string, Token[]>();
  let i = 0;
  let line = 1;
  let lineStart = 0;
  const col = (pos: number) => pos - lineStart + 1;
  const newline = (pos: number) => {
    line++;
    lineStart = pos + 1;
  };

  while (i < src.length) {
    const c = src[i] as string;
    if (c === '\n') {
      newline(i);
      i++;
      continue;
    }
    if (c === ' ' || c === '\t' || c === '\r') {
      i++;
      continue;
    }
    // # lines (only at the start of a line): #define NAME value is remembered, the rest (#include,
    // #pragma …) is skipped
    if (c === '#' && src.slice(lineStart, i).trim() === '') {
      const hashCol = col(i);
      let j = i;
      while (j < src.length && src[j] !== '\n') j++;
      const text = src.slice(i, j);
      const def = /^#\s*define\s+([A-Za-z_]\w*)(\(?)(.*)$/.exec(text);
      if (def) {
        const [, name, paren, rest] = def as unknown as [string, string, string, string];
        if (paren) throw syntaxError(line, hashCol, `Not supported in the playground yet: macros with ( ) like \`#define ${name}(…)\`. Write a function instead.`);
        const body = rest.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '').trim();
        if (body.endsWith('\\')) throw syntaxError(line, hashCol, `\`#define ${name}\` goes on over several lines (\\): keep it on one line`);
        // its value, read like code (earlier #defines inside it are expanded too)
        const valueTokens = lex(body, { ...options, macros }).filter((t) => t.kind !== 'eof');
        macros.set(name, valueTokens);
      }
      const undef = /^#\s*undef\s+([A-Za-z_]\w*)/.exec(text);
      if (undef) macros.delete(undef[1] as string);
      i = j;
      continue;
    }
    if (c === '/' && src[i + 1] === '/') {
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && src[i + 1] === '*') {
      const startLine = line;
      const startCol = col(i);
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) {
        if (src[i] === '\n') newline(i);
        i++;
      }
      if (i >= src.length) throw syntaxError(startLine, startCol, 'this /* comment is never closed with */');
      i += 2;
      continue;
    }
    const start = i;
    const tokCol = col(i);
    // numbers: 123, 1.5, 1e9, 10LL
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      let j = i;
      let isFloat = false;
      while (/[0-9]/.test(src[j] ?? '')) j++;
      if (src[j] === '.') {
        isFloat = true;
        j++;
        while (/[0-9]/.test(src[j] ?? '')) j++;
      }
      if ((src[j] === 'e' || src[j] === 'E') && /[0-9+-]/.test(src[j + 1] ?? '')) {
        isFloat = true;
        j++;
        if (src[j] === '+' || src[j] === '-') j++;
        while (/[0-9]/.test(src[j] ?? '')) j++;
      }
      const text = src.slice(i, j);
      let long = false;
      const suffix = /^[a-zA-Z]+/.exec(src.slice(j))?.[0] ?? '';
      if (suffix) {
        if (/^(ll|LL|l|L)$/.test(suffix) && !isFloat) long = true;
        else if (/^(f|F)$/.test(suffix) && isFloat) {
          /* 1.5f: a float literal, treated as double */
        } else throw syntaxError(line, col(j), `\`${text}${suffix}\` is not a number`);
        j += suffix.length;
      }
      tokens.push({ kind: 'number', text, isFloat, long, line, col: tokCol, start, end: j });
      i = j;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      let j = i;
      while (/[A-Za-z0-9_]/.test(src[j] ?? '')) j++;
      const text = src.slice(i, j);
      const macro = macros.get(text);
      if (macro) {
        // a #define'd name: its value, placed where the name is written
        for (const t of macro) tokens.push({ ...t, line, col: tokCol, start, end: j });
        i = j;
        continue;
      }
      tokens.push({ kind: KEYWORDS.has(text) ? 'keyword' : 'ident', text, line, col: tokCol, start, end: j });
      i = j;
      continue;
    }
    if (c === '"') {
      let j = i + 1;
      let value = '';
      while (j < src.length && src[j] !== '"') {
        if (src[j] === '\n') throw syntaxError(line, tokCol, 'this text in " " is never closed');
        if (src[j] === '\\') {
          const e = src[j + 1];
          value += e === 'n' ? '\n' : e === 't' ? '\t' : e === '"' ? '"' : e === '\\' ? '\\' : (e ?? '');
          j += 2;
        } else {
          value += src[j];
          j++;
        }
      }
      if (j >= src.length) throw syntaxError(line, tokCol, 'this text in " " is never closed');
      tokens.push({ kind: 'string', text: src.slice(i, j + 1), value, line, col: tokCol, start, end: j + 1 });
      i = j + 1;
      continue;
    }
    if (c === "'") {
      if (!options.chars) throw syntaxError(line, tokCol, "Not supported in the playground yet: characters in ' ' (char)");
      // 'a', '\n', '\0', '\'' …
      let j = i + 1;
      let code: number;
      if (src[j] === '\\') {
        const e = src[j + 1] ?? '';
        const escapes: Record<string, number> = { n: 10, t: 9, '0': 0, '\\': 92, "'": 39, '"': 34, r: 13, a: 7, b: 8, f: 12, v: 11 };
        if (!(e in escapes)) throw syntaxError(line, tokCol, `unknown escape \`\\${e}\` in a character`);
        code = escapes[e] as number;
        j += 2;
      } else {
        if (src[j] === "'" || src[j] === '\n' || j >= src.length) throw syntaxError(line, tokCol, "a character in ' ' is empty or never closed");
        code = (src[j] as string).charCodeAt(0);
        j += 1;
      }
      if (src[j] !== "'") throw syntaxError(line, tokCol, "a character in ' ' holds exactly one character (text needs \" \")");
      tokens.push({ kind: 'number', text: src.slice(i, j + 1), char: true, charCode: code, line, col: tokCol, start, end: j + 1 });
      i = j + 1;
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op) throw syntaxError(line, tokCol, `unexpected character \`${c}\``);
    tokens.push({ kind: 'op', text: op, line, col: tokCol, start, end: i + op.length });
    i += op.length;
  }
  tokens.push({ kind: 'eof', text: 'end of the code', line, col: col(i), start: i, end: i });
  return tokens;
}
