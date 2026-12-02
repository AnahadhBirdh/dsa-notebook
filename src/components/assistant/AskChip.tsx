// "Ask Satya about this": a small floating chip next to selected code (docs/AI_ASSISTANT.md,
// "Ask about a selection, my code, or an error").
//   AskChip            the chip itself, at a screen position
//   CodeSelectionAsk   watches selections inside the lessons' code panels (the notes' code); on
//                      phones a long-press selects text, so it works there too

import { useEffect, useState } from 'react';
import { ASK_LIMITS, ASSISTANT_NAME } from '../../config';
import { openAsk } from './assistantBus';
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

/** The selected text inside one lesson code panel (line numbers and screen-reader notes left out). */
function selectedCode(): { text: string; x: number; y: number } | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  const inCode = (node: Node | null) => (node instanceof Element ? node : node?.parentElement)?.closest('.code-block pre');
  const panel = inCode(range.startContainer);
  if (!panel || panel !== inCode(range.endContainer)) return null;
  const copy = range.cloneContents();
  copy.querySelectorAll('.code-line__num, .sr-only').forEach((el) => el.remove());
  const text = (copy.textContent ?? '').replace(/\u00a0/g, ' ').replace(/\n+$/, '');
  if (text.trim() === '') return null;
  const rect = range.getBoundingClientRect();
  return { text, x: rect.left + rect.width / 2, y: rect.bottom };
}

/** Mounted on lesson pages: the chip for selections in the notes' code panels. */
export function CodeSelectionAsk() {
  const [selected, setSelected] = useState<{ text: string; x: number; y: number } | null>(null);

  useEffect(() => {
    let frame = 0;
    const check = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setSelected(selectedCode()));
    };
    document.addEventListener('selectionchange', check);
    window.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('selectionchange', check);
      window.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
    };
  }, []);

  if (!selected) return null;
  return (
    <AskChip
      x={selected.x}
      y={selected.y}
      tooLong={selected.text.length > ASK_LIMITS.selectionChars}
      onAsk={() => {
        openAsk({ attachment: { selection: { text: selected.text, source: 'notes-code' } }, question: EXPLAIN_PROMPT });
        window.getSelection()?.removeAllRanges();
        setSelected(null);
      }}
    />
  );
}
