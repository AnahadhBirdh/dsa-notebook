// Lets an animated diagram tell the step panel which code line to highlight (factor-scan
// `codeSync`). The lesson page provides it; the value resets on every step.
import { createContext, useContext } from 'react';

export interface CodeHighlight {
  line: number | null;
  setLine: (line: number | null) => void;
}

export const CodeHighlightContext = createContext<CodeHighlight>({ line: null, setLine: () => {} });

export function useCodeHighlight(): CodeHighlight {
  return useContext(CodeHighlightContext);
}
