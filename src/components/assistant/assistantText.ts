// The Ask panel's fixed messages (docs/AI_ASSISTANT.md). UI text, not lesson content.
import { ASSISTANT_NAME } from '../../config';

export const STARTERS = [
  'Explain this step simply',
  'Give me a small example',
  'Why does this work?',
  'Give me a hint for the practice',
] as const;

export const FALLBACK_TEXT = {
  quota: `${ASSISTANT_NAME} has used up today's free questions. Here are the most related parts of the notes:`,
  unavailable: `${ASSISTANT_NAME} can't answer right now. Here are the most related parts of the notes:`,
  'own-quota': 'Your own free quota is used up for today. Here are the most related parts of the notes:',
} as const;

/** "Remember on this device" warning (docs/AI_ASSISTANT.md, "Bring your own key"). */
export const REMEMBER_WARNING = 'Only on your own device. Anyone using this browser can use your key.';

export const SLOW_DOWN_TEXT = 'Too many questions, please wait a few minutes.';
