// Lets an animated diagram talk to the step panel's code view (factor-scan `codeSync`): which code
// line to highlight, and the rows of the Variables panel. The lesson page provides it; both reset
// on every step.
import { createContext, useContext } from 'react';
import type { VariableRow } from './variables';

/** The code line(s) to highlight: one line, a range (e.g. a whole inner loop), or none. */
export type CodeLine = number | { from: number; to: number } | null;

/** Is 1-based line `n` part of the highlight? */
export function isLineActive(line: CodeLine | undefined, n: number): boolean {
  if (line === null || line === undefined) return false;
  return typeof line === 'number' ? line === n : n >= line.from && n <= line.to;
}

export interface CodeHighlight {
  line: CodeLine;
  setLine: (line: CodeLine) => void;
  variables: VariableRow[] | null;
  setVariables: (rows: VariableRow[] | null) => void;
}

export const CodeHighlightContext = createContext<CodeHighlight>({
  line: null,
  setLine: () => {},
  variables: null,
  setVariables: () => {},
});

export function useCodeHighlight(): CodeHighlight {
  return useContext(CodeHighlightContext);
}
