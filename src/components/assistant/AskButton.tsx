// The "Ask {ASSISTANT_NAME}" button, in the top-right corner of the header on lesson pages. The header
// stays at the top while the page scrolls, so the button never covers the lesson or Back / Next.
// On phones it shrinks to the spark icon + "Ask AI" (the full name and tagline stay in its
// accessible name and in the panel's header).

import { forwardRef } from 'react';
import { ASSISTANT_NAME, ASSISTANT_TAGLINE } from '../../config';
import { SparkIcon } from './SparkIcon';

interface AskButtonProps {
  hidden: boolean;
  onClick: () => void;
}

export const AskButton = forwardRef<HTMLButtonElement, AskButtonProps>(function AskButton({ hidden, onClick }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      className="ask-fab"
      hidden={hidden}
      onClick={onClick}
      aria-label={`Ask ${ASSISTANT_NAME} (${ASSISTANT_TAGLINE})`}
      aria-keyshortcuts="/"
      title="Ask a doubt about this step (shortcut: /)"
    >
      <SparkIcon />
      <span className="ask-fab__text" aria-hidden="true">
        <span className="ask-fab__name">
          <span className="ask-fab__long">Ask {ASSISTANT_NAME}</span>
          <span className="ask-fab__short">Ask AI</span>
        </span>
        <span className="ask-fab__tagline">{ASSISTANT_TAGLINE}</span>
      </span>
    </button>
  );
});
