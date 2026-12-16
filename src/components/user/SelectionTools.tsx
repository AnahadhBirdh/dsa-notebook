// Floating chips next to selected lesson text (docs/MY_NOTES.md, docs/AI_ASSISTANT.md):
//   "Add to my notes"          in the mentor's notes, the guide narration, and the code: saved as a
//                              Quote with where it came from ("From the notes · Class 1 · step 20")
//   "Ask Notebook AI about this" in the code panels only
// On phones a long-press selects text, so this works there too.

import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ASK_LIMITS, ASSISTANT_NAME } from '../../config';
import { openAsk } from '../assistant/assistantBus';
import { EXPLAIN_PROMPT } from '../assistant/AskChip';
import { SparkIcon } from '../assistant/SparkIcon';
import { addQuote } from '../../user/actions';
import { useUser } from '../../user/context';
import type { QuoteSource } from '../../user/model';
import { PencilIcon } from './NoteView';

interface Selected {
  text: string;
  from: QuoteSource;
  x: number;
  y: number;
}

const AREAS: [string, QuoteSource][] = [
  ['.code-block pre', 'code'],
  ['.notes', 'notes'],
  ['.narration', 'guide'],
];

function readSelection(): Selected | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  const el = (n: Node | null) => (n instanceof Element ? n : n?.parentElement) ?? null;
  for (const [selector, from] of AREAS) {
    const area = el(range.startContainer)?.closest(selector);
    if (!area || area !== el(range.endContainer)?.closest(selector)) continue;
    const copy = range.cloneContents();
    copy.querySelectorAll('.code-line__num, .sr-only, .guide__label').forEach((x) => x.remove());
    const text = (copy.textContent ?? '').replace(/\u00a0/g, ' ').replace(/\n+$/, '').trim();
    if (!text) return null;
    const rect = range.getBoundingClientRect();
    return { text, from, x: rect.left + rect.width / 2, y: rect.bottom };
  }
  return null;
}

interface SelectionToolsProps {
  /** null in the mentor's Review mode: no "Add to my notes" there. */
  stepKey: string | null;
}

export function SelectionTools({ stepKey }: SelectionToolsProps) {
  const { update } = useUser();
  const [selected, setSelected] = useState<Selected | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let frame = 0;
    const check = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setSelected(readSelection()));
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

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), 4000);
    return () => clearTimeout(timer);
  }, [saved]);

  const clear = () => {
    window.getSelection()?.removeAllRanges();
    setSelected(null);
  };

  const canAsk = selected?.from === 'code';
  const tooLong = selected !== null && selected.text.length > ASK_LIMITS.selectionChars;
  const width = 250;
  const left = selected ? Math.max(8, Math.min(selected.x - width / 2, window.innerWidth - width - 8)) : 0;
  const top = selected ? Math.min(selected.y + 8, window.innerHeight - 100) : 0;

  return (
    <>
      {selected && (
        <div className="sel-tools" style={{ left, top }} onMouseDown={(e) => e.preventDefault()}>
          {stepKey && (
            <button
              type="button"
              className="sel-chip is-note"
              onClick={() => {
                update((d) => addQuote(d, { text: selected.text, from: selected.from, stepKey }).data);
                setSaved(true);
                clear();
              }}
            >
              <PencilIcon /> Add to my notes
            </button>
          )}
          {canAsk && (
            <button
              type="button"
              className="sel-chip"
              disabled={tooLong}
              onClick={() => {
                openAsk({ attachment: { selection: { text: selected.text, source: 'notes-code' } }, question: EXPLAIN_PROMPT });
                clear();
              }}
            >
              <SparkIcon size={14} /> {tooLong ? `Select less (≤ ${ASK_LIMITS.selectionChars} characters)` : `Ask ${ASSISTANT_NAME} about this`}
            </button>
          )}
        </div>
      )}
      {saved && (
        <p className="yn-toast" role="status">
          Added to your notes. <Link to="/my">See all my notes</Link>
        </p>
      )}
    </>
  );
}
