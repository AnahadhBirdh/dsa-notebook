// "Ask Notebook AI about this": a small floating chip next to selected code (docs/AI_ASSISTANT.md,
// "Ask about a selection, my code, or an error").
//   AskChip   the chip itself, at a screen position (the playground editor uses it). On lesson pages,
//             src/components/user/SelectionTools.tsx shows it together with "Add to my notes".

import { ASK_LIMITS, ASSISTANT_NAME } from '../../config';
import { SparkIcon } from './SparkIcon';

export const EXPLAIN_PROMPT = 'Explain this part:';

interface AskChipProps {
  x: number;
  y: number;
  tooLong: boolean;
  onAsk: () => void;
}

export function AskChip({ x, y, tooLong, onAsk }: AskChipProps) {
  const width = 230;
  const left = Math.max(8, Math.min(x - width / 2, window.innerWidth - width - 8));
  const top = Math.min(y + 8, window.innerHeight - 52);
  return (
    <button
      type="button"
      className="ask-float"
      style={{ left, top }}
      // keep the selection: don't let the press move focus first
      onMouseDown={(e) => e.preventDefault()}
      onClick={onAsk}
      disabled={tooLong}
    >
      <SparkIcon size={15} />
      {tooLong ? `Select less (at most ${ASK_LIMITS.selectionChars} characters)` : `Ask ${ASSISTANT_NAME} about this`}
    </button>
  );
}
