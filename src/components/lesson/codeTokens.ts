// A tiny tokenizer for colouring code from the notes (C/C++-like languages): comments,
// strings, numbers, keywords/types. No library: enough to make the notes' code readable.

export type TokenKind = 'comment' | 'string' | 'number' | 'keyword' | 'type' | 'plain';

export interface Token {
  kind: TokenKind;
  text: string;
}

const KEYWORDS = new Set([
  'if', 'else', 'for', 'while', 'do', 'return', 'break', 'continue', 'switch', 'case', 'default',
  'new', 'delete', 'class', 'struct', 'public', 'private', 'protected', 'static', 'const',
  'using', 'namespace', 'include', 'true', 'false', 'nullptr', 'sizeof', 'template', 'typename',
]);

const TYPES = new Set([
  'int', 'long', 'short', 'char', 'bool', 'float', 'double', 'void', 'auto', 'unsigned',
  'signed', 'string', 'vector', 'std',
]);

// One pattern per token kind, tried in this order at each position.
const PATTERN =
  /(\/\/.*$)|(\/\*[\s\S]*?(?:\*\/|$))|("(?:\\.|[^"\\])*"?|'(?:\\.|[^'\\])*'?)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)/g;

/**
 * Splits one line into tokens. `inComment` says whether the previous line ended inside a
 * block comment; the returned `inComment` is the same for the end of this line.
 */
export function tokenizeLine(line: string, inComment: boolean): { tokens: Token[]; inComment: boolean } {
  const tokens: Token[] = [];
  let rest = line;

  if (inComment) {
    const end = rest.indexOf('*/');
    if (end === -1) return { tokens: [{ kind: 'comment', text: rest }], inComment: true };
    tokens.push({ kind: 'comment', text: rest.slice(0, end + 2) });
    rest = rest.slice(end + 2);
  }

  let last = 0;
  let stillInComment = false;
  for (const match of rest.matchAll(PATTERN)) {
    const start = match.index;
    if (start > last) tokens.push({ kind: 'plain', text: rest.slice(last, start) });
    const [text, lineComment, blockComment, str, num, word] = match;
    if (lineComment) tokens.push({ kind: 'comment', text });
    else if (blockComment) {
      tokens.push({ kind: 'comment', text });
      stillInComment = !text.endsWith('*/') || text.length < 4;
    } else if (str) tokens.push({ kind: 'string', text });
    else if (num) tokens.push({ kind: 'number', text });
    else if (word && KEYWORDS.has(word)) tokens.push({ kind: 'keyword', text });
    else if (word && TYPES.has(word)) tokens.push({ kind: 'type', text });
    else tokens.push({ kind: 'plain', text });
    last = start + text.length;
  }
  if (last < rest.length) tokens.push({ kind: 'plain', text: rest.slice(last) });
  return { tokens, inComment: stillInComment };
}

export function tokenizeCode(content: string): Token[][] {
  let inComment = false;
  return content.split('\n').map((line) => {
    const result = tokenizeLine(line, inComment);
    inComment = result.inComment;
    return result.tokens;
  });
}
