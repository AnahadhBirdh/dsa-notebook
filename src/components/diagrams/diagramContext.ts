// What a diagram knows about the step it is drawn in (provided by DiagramRenderer).
import { createContext, useContext, useMemo } from 'react';
import { narrationFrames } from '../../lib/narration';
import type { Diagram, Lesson, Step } from '../../types/lesson';

export interface DiagramContextValue {
  lesson: Lesson;
  step: Step;
}

export const DiagramContext = createContext<DiagramContextValue | null>(null);

export function useDiagramContext(): DiagramContextValue | null {
  return useContext(DiagramContext);
}

/** The narration of every frame of this diagram (override, data, or computed templates). */
export function useNarration(diagram: Diagram): string[] {
  const context = useDiagramContext();
  const code = context?.step.code;
  return useMemo(() => narrationFrames(diagram, { code }) ?? [], [diagram, code]);
}
