// UI v2.1 (docs/UI_V2_1.md section 2): a code step's code panel lives in the narration lane, under
// the bubble, result card and figure tiles. The lesson page provides the panel; the animated
// diagram that draws the lane shows it and "claims" it, so the page knows not to show it elsewhere.
import { createContext, useContext, useLayoutEffect, type ReactNode } from 'react';

export interface LaneCode {
  code: ReactNode;
  claim: (on: boolean) => void;
}

export const LaneCodeContext = createContext<LaneCode | null>(null);

/** The code panel for this lane (null: none); claims it while mounted. */
export function useLaneCode(): ReactNode {
  const lane = useContext(LaneCodeContext);
  useLayoutEffect(() => {
    if (!lane) return;
    lane.claim(true);
    return () => lane.claim(false);
  }, [lane]);
  return lane?.code ?? null;
}
