// "Guess first" (docs/LESSON_FORMAT.md, the `predict` interaction): the student's choice per step,
// remembered in their notes store. Until they guess (or press "Show answer"), the step's `answer`,
// Extra summaries and the diagram's Play stay hidden / locked. The mentor's Review mode sees all.
import { createContext, useContext } from 'react';
import { useReviewMode } from '../lib/reviewMode';
import type { Interaction, PredictInteraction } from '../types/lesson';
import { useUser } from './context';

export const SKIPPED = -1;

export interface PredictState {
  /** The predict question of this step, if it has one. */
  predict: PredictInteraction | null;
  /** null = not answered yet; -1 = "Show answer"; else the chosen option. */
  choice: number | null;
  /** The answer may be shown (guessed, skipped, no question, or Review mode). */
  answered: boolean;
  choose: (option: number) => void;
}

export function usePredict(key: string, interaction: Interaction | undefined): PredictState {
  const { data, update } = useUser();
  const review = useReviewMode();
  const predict = interaction?.type === 'predict' ? interaction : null;
  const stored = data.predictions[key];
  const choice = stored === undefined ? null : stored;
  return {
    predict,
    choice,
    answered: predict === null || choice !== null || review,
    choose: (option) => update((d) => ({ ...d, predictions: { ...d.predictions, [key]: option } })),
  };
}

/** For the diagram: Play is locked until the guess is made; Extra summaries wait for it too. */
export interface PredictGate {
  locked: boolean;
  answered: boolean;
}

export const PredictGateContext = createContext<PredictGate>({ locked: false, answered: true });

export function usePredictGate(): PredictGate {
  return useContext(PredictGateContext);
}

export function predictNarration(p: PredictInteraction, choice: number | null): string {
  const right = p.options[p.correct] ?? '';
  const why = p.why ? ` ${p.why}` : '';
  if (choice === null) return `Make a guess first: ${p.question}`;
  if (choice === SKIPPED) return `The answer is **${right}**.${why}`;
  if (choice === p.correct) return `**Correct!**${why}`;
  return `Not quite: the answer is **${right}**.${why}`;
}
