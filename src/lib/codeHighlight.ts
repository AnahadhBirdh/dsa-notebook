// Lets an animated diagram talk to the step panel's code view (factor-scan `codeSync`): which code
// line to highlight, and the rows of the Variables panel. The lesson page provides it; both reset
// on every step.
import { createContext, useContext } from 'react';
import type { VariableRow } from './variables';

export interface CodeHighlight {
  line: number | null;
  setLine: (line: number | null) => void;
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
