// Playground errors: always with a line (and a column for syntax errors), in plain words
// (docs/PLAYGROUND.md, "Errors").

export type PlaygroundErrorKind = 'syntax' | 'name' | 'type' | 'runtime' | 'runaway' | 'recursion' | 'unsupported' | 'limit';

export class PlaygroundError extends Error {
  readonly kind: PlaygroundErrorKind;
  readonly line: number;
  readonly col: number | null;
  /** What the real compiler says about the same mistake ("gcc: invalid use of void expression"). */
  compiler: string | null = null;

  constructor(kind: PlaygroundErrorKind, message: string, line: number, col: number | null = null) {
    super(message);
    this.name = 'PlaygroundError';
    this.kind = kind;
    this.line = line;
    this.col = col;
  }
}

/** "Line 2, col 18: …" for syntax errors, "Line 4: …" for the rest. */
export function at(line: number, col: number | null, text: string): string {
  return col === null ? `Line ${line}: ${text}` : `Line ${line}, col ${col}: ${text}`;
}

export function syntaxError(line: number, col: number, text: string): PlaygroundError {
  return new PlaygroundError('syntax', at(line, col, text), line, col);
}

export function unsupported(what: string, line: number, col: number | null = null): PlaygroundError {
  return new PlaygroundError('unsupported', at(line, col, `Not supported in the playground yet: ${what}`), line, col);
}
