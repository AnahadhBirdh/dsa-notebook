// The "Ask {ASSISTANT_NAME}" button, at the right end of the header row on every page (Part 29) (UI v2: it is
// rendered into the header's slot, so it takes part in the header's layout and never covers the nav).
// On phones it shrinks to the spark icon + "Ask AI" (the full name and tagline stay in its
// accessible name and in the panel's header).

import { forwardRef } from 'react';
import { createPortal } from 'react-dom';
import { useSlot } from '../../lib/useSlot';
import { ASSISTANT_NAME, ASSISTANT_TAGLINE } from '../../config';
import { SparkIcon } from './SparkIcon';

interface AskButtonProps {
  /** The panel is open (the button stays, dark: docs/PAGES_V2_5.md section 5). */
  hidden: boolean;
  onClick: () => void;
}

export const AskButton = forwardRef<HTMLButtonElement, AskButtonProps>(function AskButton({ hidden, onClick }, ref) {
  // the header's slot (Header renders it); found after the first commit
  const slot = useSlot('header-ask-slot');
  const button = (
    <button
      ref={ref}
      type="button"
      className={`ask-fab${hidden ? ' is-open' : ''}`}
      aria-expanded={hidden}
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
      <kbd className="ask-fab__key" aria-hidden="true">
        /
      </kbd>
    </button>
  );
  return slot ? createPortal(button, slot) : button;
});
