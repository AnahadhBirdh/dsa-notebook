// The Ask panel (docs/AI_ASSISTANT.md, "The Ask panel", "Privacy notice", "Fallback"): slides in
// from the right (full screen on phones). Two tabs: "Ask" (the AI conversation) and "Search the
// notes" (no AI). This component draws; AskAssistant owns the conversation and sends questions.
// "Use my own free Gemini key" opens the key settings in place of the conversation.

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ASK_LIMITS, ASSISTANT_NAME, ASSISTANT_TAGLINE } from '../../config';
import type { OwnKey } from '../../lib/ownKey';
import { searchNotes } from '../../lib/search';
import { FALLBACK_TEXT, STARTERS } from './assistantText';
import { ChatCode, ChatMarkdown } from './ChatMarkdown';
import { getSearchIndex, type Attachment, type ChatItem } from './chatStore';
import { NoteResults } from './NoteResults';
import { OwnKeySettings } from './OwnKeySettings';
import { SparkIcon } from './SparkIcon';

interface AskPanelProps {
  /** "About: Class 1 · step 20 · Code: countFactorsOpt" */
  aboutText: string;
  items: readonly ChatItem[];
  pending: boolean;
  privacyAccepted: boolean;
  review: boolean;
  search: string;
  onAcceptPrivacy: () => void;
  onSend: (question: string) => void;
  onRetry: (item: Extract<ChatItem, { kind: 'error' }>) => void;
  /** "Save to my notes" under an answer. */
  onSaveAnswer: (text: string) => void;
  onClose: () => void;
  /** A link inside the panel was followed. */
  onNavigate: () => void;
  /** The student's own Gemini key, if they set one ("Bring your own key"). */
  ownKey: OwnKey | null;
  onSaveKey: (own: OwnKey) => boolean;
  onRemoveKey: () => void;
  /** Attached to the next question (a selected piece of code, the student's code, an error). */
  attachment: Attachment | null;
  onClearAttachment: () => void;
  /** Text to start the question box with ("Explain this part:"); a new key resets the box. */
  prefill: { text: string; key: number };
}

type Tab = 'ask' | 'search';

export function AskPanel(props: AskPanelProps) {
  const { aboutText, items, pending, privacyAccepted, review, search, onAcceptPrivacy, onSend, onRetry, onClose, onNavigate, onSaveAnswer } = props;
  const { ownKey, onSaveKey, onRemoveKey, attachment, onClearAttachment, prefill } = props;
  const [tab, setTab] = useState<Tab>('ask');
  const [showKey, setShowKey] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState(prefill.text);
  // A new prefill (e.g. "Explain this part:" after selecting code): start the box with it.
  const [prefillKey, setPrefillKey] = useState(prefill.key);
  if (prefillKey !== prefill.key) {
    setPrefillKey(prefill.key);
    setDraft(prefill.text);
    setTab('ask');
    setShowKey(false);
  }
  const [query, setQuery] = useState('');
  const titleId = useId();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const acceptRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const logRef = useRef<HTMLDivElement>(null);

  // Focus: the question box (or the privacy button) when the panel or a tab opens.
  useEffect(() => {
    if (tab === 'search') searchRef.current?.focus();
    else if (showKey) rootRef.current?.querySelector<HTMLInputElement>('.own-key input')?.focus();
    else if (privacyAccepted) inputRef.current?.focus();
    else acceptRef.current?.focus();
  }, [tab, privacyAccepted, showKey]);

  // …and put the cursor at its end, ready to type.
  useEffect(() => {
    if (prefill.key === 0) return;
    const box = inputRef.current;
    if (box) {
      box.focus();
      box.setSelectionRange(box.value.length, box.value.length);
    }
  }, [prefill.key]);

  const openKey = () => {
    setTab('ask');
    setShowKey(true);
  };

  // Keep the newest message in view.
  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [items, pending, tab, showKey]);

  const index = getSearchIndex();
  const hits = useMemo(() => (tab === 'search' ? searchNotes(index, query, 8) : []), [index, query, tab]);

  const submit = (text: string) => {
    const question = text.trim();
    if (!question || pending || !privacyAccepted) return;
    onSend(question.slice(0, ASK_LIMITS.questionChars));
    setDraft('');
  };

  const onInputKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit(draft);
    }
  };

  return (
    <div className="ask-panel__inner" ref={rootRef}>
      <header className="ask-panel__head">
        <SparkIcon size={20} />
        <div className="ask-panel__who">
          <h2 id={titleId} className="ask-panel__name">
            {ASSISTANT_NAME}
          </h2>
          <p className="ask-panel__tagline">{ASSISTANT_TAGLINE}</p>
          {ownKey && (
            <p className="ask-panel__own">
              <KeyIcon /> Using your own key
            </p>
          )}
        </div>
        <button type="button" className="ask-panel__close" onClick={onClose} aria-label={`Close ${ASSISTANT_NAME}`}>
          <span aria-hidden="true">×</span>
        </button>
      </header>

      <p className="ask-panel__about">{aboutText}</p>

      <div className="ask-tabs" role="tablist" aria-label={`${ASSISTANT_NAME} panel`}>
        {(['ask', 'search'] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            id={`${titleId}-tab-${t}`}
            aria-controls={`${titleId}-panel-${t}`}
            aria-selected={tab === t}
            tabIndex={tab === t ? 0 : -1}
            className={`ask-tab${tab === t ? ' is-active' : ''}`}
            onClick={() => setTab(t)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') setTab(t === 'ask' ? 'search' : 'ask');
            }}
          >
            {t === 'ask' ? 'Ask' : 'Search the notes'}
          </button>
        ))}
      </div>

      {tab === 'ask' && showKey ? (
        <div className="ask-panel__body" role="tabpanel" id={`${titleId}-panel-ask`} aria-labelledby={`${titleId}-tab-ask`}>
          <OwnKeySettings current={ownKey} onSave={onSaveKey} onRemove={onRemoveKey} onBack={() => setShowKey(false)} />
        </div>
      ) : tab === 'ask' ? (
        <div className="ask-panel__body" role="tabpanel" id={`${titleId}-panel-ask`} aria-labelledby={`${titleId}-tab-ask`}>
          <div className="ask-log" ref={logRef} role="log" aria-label="Conversation">
            {!privacyAccepted && (
              <div className="ask-privacy">
                <p>
                  <strong>Before you ask:</strong> your questions are sent to Google's Gemini AI (free tier). Google may use
                  them to improve its products. <strong>Don't type personal information</strong> (names, phone numbers,
                  passwords). Answers are written by an AI and can be wrong: the mentor's notes are the real source.
                </p>
                <button ref={acceptRef} type="button" className="ask-privacy__ok" onClick={onAcceptPrivacy}>
                  I understand
                </button>
              </div>
            )}

            {privacyAccepted && items.length === 0 && (
              <div className="ask-starters">
                <p className="ask-starters__hint">Ask a doubt about this step, or start with:</p>
                {STARTERS.map((s) => (
                  <button key={s} type="button" className="ask-chip" disabled={pending} onClick={() => submit(s)}>
                    {s}
                  </button>
                ))}
              </div>
            )}

            {items.map((item) => (
              <ChatItemView
                key={item.id}
                item={item}
                review={review}
                search={search}
                onRetry={onRetry}
                onNavigate={onNavigate}
                pending={pending}
                onOpenKey={ownKey ? null : openKey}
                onSaveAnswer={onSaveAnswer}
              />
            ))}

            {pending && (
              <div className="ask-msg ask-msg--assistant ask-typing" role="status">
                <span className="sr-only">{ASSISTANT_NAME} is writing an answer…</span>
                <span className="ask-typing__dot" aria-hidden="true" />
                <span className="ask-typing__dot" aria-hidden="true" />
                <span className="ask-typing__dot" aria-hidden="true" />
              </div>
            )}
          </div>

          <form
            className="ask-input"
            onSubmit={(e) => {
              e.preventDefault();
              submit(draft);
            }}
          >
            {attachment && <AttachmentCard attachment={attachment} onRemove={onClearAttachment} />}
            <label className="sr-only" htmlFor={`${titleId}-q`}>
              Your question for {ASSISTANT_NAME}
            </label>
            <textarea
              ref={inputRef}
              id={`${titleId}-q`}
              className="ask-input__box"
              rows={2}
              maxLength={ASK_LIMITS.questionChars}
              placeholder={privacyAccepted ? 'Type your doubt… (Enter to send)' : 'Read the note above first'}
              value={draft}
              disabled={!privacyAccepted}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onInputKey}
              aria-describedby={`${titleId}-count`}
            />
            <div className="ask-input__row">
              <span id={`${titleId}-count`} className="ask-input__count">
                {draft.length}/{ASK_LIMITS.questionChars}
              </span>
              <button type="button" className="ask-ownkey-link" onClick={openKey}>
                <KeyIcon /> {ownKey ? 'Your own key: change' : 'Use my own free Gemini key'}
              </button>
              <button type="submit" className="ask-input__send" disabled={!privacyAccepted || pending || draft.trim() === ''}>
                {pending ? 'Waiting…' : 'Ask'}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="ask-panel__body" role="tabpanel" id={`${titleId}-panel-search`} aria-labelledby={`${titleId}-tab-search`}>
          <div className="ask-search">
            <label className="ask-search__label" htmlFor={`${titleId}-s`}>
              Search the notes (no AI)
            </label>
            <input
              ref={searchRef}
              id={`${titleId}-s`}
              type="search"
              className="ask-search__box"
              placeholder="e.g. i*i <= N, log, dijkstra"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className="ask-search__results" aria-live="polite">
              {query.trim() !== '' && <NoteResults hits={hits} search={search} onNavigate={onNavigate} />}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface ChatItemViewProps {
  item: ChatItem;
  review: boolean;
  search: string;
  pending: boolean;
  onRetry: AskPanelProps['onRetry'];
  onNavigate: () => void;
  /** Offered next to the notes search when the shared quota is used up (null: already own key). */
  onOpenKey: (() => void) | null;
  onSaveAnswer: (text: string) => void;
}

function ChatItemView({ item, review, search, pending, onRetry, onNavigate, onOpenKey, onSaveAnswer }: ChatItemViewProps) {
  const [saved, setSaved] = useState(false);
  switch (item.kind) {
    case 'user':
      return (
        <div className="ask-msg ask-msg--user">
          <span className="sr-only">You: </span>
          {item.attachment && <AttachmentQuote attachment={item.attachment} />}
          {item.text}
        </div>
      );
    case 'answer':
      return (
        <div className="ask-msg ask-msg--assistant">
          <span className="sr-only">{ASSISTANT_NAME}: </span>
          <ChatMarkdown text={item.text} links={item.links} search={search} onNavigate={onNavigate} />
          {!review && (
            <button
              type="button"
              className="ask-save"
              disabled={saved}
              onClick={() => {
                onSaveAnswer(item.text);
                setSaved(true);
              }}
            >
              {saved ? 'Saved to my notes ✓' : 'Save to my notes'}
            </button>
          )}
          {review && (
            <p className="ask-msg__context">
              Context: {item.about.label}
            </p>
          )}
        </div>
      );
    case 'fallback':
      return (
        <div className="ask-msg ask-msg--fallback">
          <p>{FALLBACK_TEXT[item.reason]}</p>
          {item.reason === 'quota' && onOpenKey && (
            <button type="button" className="ask-chip ask-chip--key" onClick={onOpenKey}>
              <KeyIcon /> Use your own free key
            </button>
          )}
          <NoteResults hits={searchNotes(getSearchIndex(), item.query, 5)} search={search} onNavigate={onNavigate} />
        </div>
      );
    case 'notice':
      return (
        <p className="ask-msg ask-msg--notice" role="alert">
          {item.text}
        </p>
      );
    case 'error':
      return (
        <div className="ask-msg ask-msg--error" role="alert">
          <p>Something went wrong while sending your question. Check your connection.</p>
          <button type="button" className="ask-retry" disabled={pending} onClick={() => onRetry(item)}>
            Try again
          </button>
        </div>
      );
  }
}

function KeyIcon() {
  return (
    <svg className="key-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <circle cx="5" cy="8" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8.2 8h6.3M12.2 8v2.6M14.4 8v2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** What a question is about, in words. */
function attachmentTitle(a: Attachment): string {
  if (a.selection?.source === 'notes-code') return "Selected from the notes' code";
  if (a.selection?.source === 'playground') return 'Selected from your code';
  if (a.error !== undefined) return 'Your code and its error';
  return 'Your code';
}

/** Above the question box: what will be sent with the next question (removable). */
function AttachmentCard({ attachment, onRemove }: { attachment: Attachment; onRemove: () => void }) {
  return (
    <div className="ask-attach">
      <div className="ask-attach__head">
        <span>Asking about: {attachmentTitle(attachment)}</span>
        <button type="button" className="ask-attach__remove" onClick={onRemove} aria-label="Remove the attached code">
          ×
        </button>
      </div>
      <AttachmentQuote attachment={attachment} compact />
    </div>
  );
}

/** The attached code (and error), quoted. */
function AttachmentQuote({ attachment, compact = false }: { attachment: Attachment; compact?: boolean }) {
  const code = attachment.selection?.text ?? attachment.code ?? '';
  return (
    <div className={`ask-quote${compact ? ' is-compact' : ''}`}>
      {!compact && <p className="ask-quote__title">{attachmentTitle(attachment)}</p>}
      {code && <ChatCode content={code} />}
      {attachment.error !== undefined && <p className="ask-quote__error">{attachment.error}</p>}
    </div>
  );
}
