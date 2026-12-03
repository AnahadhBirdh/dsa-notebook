// One of the student's notes, in the "Your notes" style (docs/MY_NOTES.md): blue ink on a yellow
// sticky note with a pencil icon, so it can never be mistaken for the mentor's notes or the guide.
// Rendered as SAFE Markdown (no HTML); saved quotes show where they came from, with a link back.

import { Link } from 'react-router';
import { ChatCode, ChatMarkdown } from '../assistant/ChatMarkdown';
import type { Note, Quote } from '../../user/model';
import { resolveStepKey } from '../../user/stepRefs';

export function PencilIcon() {
  return (
    <svg className="yn-pencil" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path d="M11.3 1.8a1.6 1.6 0 0 1 2.3 0l.6.6a1.6 1.6 0 0 1 0 2.3L5.6 13.3 2 14l.7-3.6z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M9.8 3.3l2.9 2.9" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

const SOURCE: Record<Quote['from'], string> = { notes: 'From the notes', code: "From the notes' code", guide: 'From the guide', ai: 'AI answer: may contain mistakes' };

export function QuoteView({ quote, onNavigate }: { quote: Quote; onNavigate?: () => void }) {
  const ref = quote.stepKey ? resolveStepKey(quote.stepKey) : null;
  return (
    <figure className={`yn-quote is-${quote.from}`}>
      {quote.from === 'code' ? <ChatCode content={quote.text} /> : quote.from === 'ai' ? <ChatMarkdown text={quote.text} links={[]} search="" onNavigate={() => {}} /> : <blockquote>{quote.text}</blockquote>}
      <figcaption>
        {SOURCE[quote.from]}
        {ref && (
          <>
            {' · '}
            <Link to={ref.path} onClick={onNavigate}>
              {ref.label}
            </Link>
          </>
        )}
      </figcaption>
    </figure>
  );
}

export function NoteView({ note, onNavigate }: { note: Note; onNavigate?: () => void }) {
  return (
    <div className="yn-view">
      {note.title && <p className="yn-title">{note.title}</p>}
      {note.quotes.map((q, k) => (
        <QuoteView key={k} quote={q} onNavigate={onNavigate} />
      ))}
      {note.body.trim() !== '' && <ChatMarkdown text={note.body} links={[]} search="" onNavigate={() => {}} />}
      {note.tags.length > 0 && (
        <p className="yn-tags">
          {note.tags.map((t) => (
            <span key={t} className="yn-tag">
              #{t}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
