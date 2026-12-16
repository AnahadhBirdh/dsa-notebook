// Ask Notebook AI: the AI helper's panel (docs/PAGES_V2_5.md section 5). One panel for every page,
// sliding in from the right. Top to bottom:
//   header       ✦ Ask Notebook AI · "AI helper · not your mentor · can make mistakes" · ✕
//   About chip   what a question is about (✕: ask without it) and what will be sent
//   first use    "Stuck? Ask in your own words.", What is sent (✓ / ✗), the Gemini free-tier notice,
//                OK, start asking · Use my own Gemini key instead (kept only in this browser)
//   chat         suggested questions; answers with source chips, Helpful? 👍 👎, Copy, Save to My
//                Notes, follow-ups. Hint only: "HINT 1 OF 3", Next hint / I got it ✓. Quiz me:
//                one question at a time with option cards.
//   footer       Explain · Hint only · Quiz me, the question box, "Your own notes are never sent"
// AskAssistant owns the conversation and sends; this component draws. If the AI can't answer, the
// related parts of the notes are shown instead (Search the notes), never a retry loop.

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router';
import { ASK_LIMITS, ASSISTANT_NAME, ASSISTANT_TAGLINE } from '../../config';
import type { OwnKey } from '../../lib/ownKey';
import { searchNotes } from '../../lib/search';
import { parseQuiz } from '../../lib/askModes';
import type { AskMode } from './assistantBus';
import { FALLBACK_TEXT } from './assistantText';
import { ChatCode, ChatMarkdown } from './ChatMarkdown';
import { getSearchIndex, type Attachment, type ChatItem } from './chatStore';
import { NoteResults } from './NoteResults';
import { OwnKeySettings } from './OwnKeySettings';
import { SparkIcon } from './SparkIcon';
import { MathText } from '../lesson/MathText';

/** A source the answers are based on: the notes page of the step asked about. */
export interface AskSource {
  label: string;
  path: string;
}

interface AskPanelProps {
  /** "Class 4 · Homework 1", "Your code", "The course" */
  aboutText: string;
  /** "step text + code" */
  sends: string;
  /** Ask without the page's context (null: already without). */
  onClearAbout: (() => void) | null;
  source: AskSource | null;
  suggestions: readonly string[];
  items: readonly ChatItem[];
  pending: boolean;
  privacyAccepted: boolean;
  review: boolean;
  search: string;
  mode: AskMode;
  onMode: (mode: AskMode) => void;
  onAcceptPrivacy: () => void;
  onSend: (question: string) => void;
  onRetry: (item: Extract<ChatItem, { kind: 'error' }>) => void;
  /** "Save to My Notes" under an answer. */
  onSaveAnswer: (text: string) => void;
  onClose: () => void;
  /** A link inside the panel was followed. */
  onNavigate: () => void;
  ownKey: OwnKey | null;
  onSaveKey: (own: OwnKey) => boolean;
  onRemoveKey: () => void;
  attachment: Attachment | null;
  onClearAttachment: () => void;
  prefill: { text: string; key: number };
}

const PLACEHOLDER: Record<AskMode, string> = {
  explain: 'Ask about this…',
  hint: 'Ask for a hint (no full answer)…',
  quiz: 'Say "Quiz me" to start…',
};

const MODE_LABEL: Record<AskMode, string> = { explain: 'Explain', hint: 'Hint only', quiz: 'Quiz me' };

/** Hints in a row are numbered "HINT 1 OF 3"; after 3, Next hint stops. */
export const HINTS_PER_RUN = 3;

export function AskPanel(props: AskPanelProps) {
  const { aboutText, sends, onClearAbout, source, suggestions, items, pending, privacyAccepted, review, search, mode, onMode, onAcceptPrivacy, onSend, onRetry, onClose, onNavigate, onSaveAnswer } = props;
  const { ownKey, onSaveKey, onRemoveKey, attachment, onClearAttachment, prefill } = props;
  const [showKey, setShowKey] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState(prefill.text);
  const [prefillKey, setPrefillKey] = useState(prefill.key);
  if (prefillKey !== prefill.key) {
    setPrefillKey(prefill.key);
    setDraft(prefill.text);
    setShowKey(false);
  }
  const titleId = useId();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const acceptRef = useRef<HTMLButtonElement>(null);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (showKey) rootRef.current?.querySelector<HTMLInputElement>('.own-key input')?.focus();
    else if (privacyAccepted) inputRef.current?.focus();
    else acceptRef.current?.focus();
  }, [privacyAccepted, showKey]);

  useEffect(() => {
    if (prefill.key === 0) return;
    const box = inputRef.current;
    if (box) {
      box.focus();
      box.setSelectionRange(box.value.length, box.value.length);
    }
  }, [prefill.key]);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [items, pending, showKey]);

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

  // hint numbering: the hint answers since the last "I got it"
  let hintRun = 0;
  const hintNumbers = new Map<number, number>();
  for (const it of items) {
    if (it.kind === 'notice' && it.text.startsWith('✓')) hintRun = 0;
    if (it.kind === 'answer' && it.style === 'hint') hintNumbers.set(it.id, ++hintRun);
  }
  const lastAnswerId = [...items].reverse().find((it) => it.kind === 'answer')?.id ?? null;

  return (
    <div className="ask-panel__inner ask2" ref={rootRef}>
      <header className="ask2-head">
        <span className="ask2-spark" aria-hidden="true">
          <SparkIcon size={18} />
        </span>
        <div className="ask2-who">
          <h2 id={titleId} className="ask2-name">
            Ask {ASSISTANT_NAME}
          </h2>
          <p className="ask2-tagline">{ASSISTANT_TAGLINE}</p>
          {ownKey && (
            <p className="ask-panel__own">
              <KeyIcon /> Using your own key
            </p>
          )}
        </div>
        <button type="button" className="ask2-close" onClick={onClose} aria-label={`Close ${ASSISTANT_NAME}`}>
          ✕
        </button>
      </header>

      <div className="ask2-about">
        <span className="ask2-about__label">About</span>
        <span className="ask2-about__chip">
          {aboutText}
          {onClearAbout && (
            <button type="button" className="ask2-about__x" aria-label="Ask without this context" onClick={onClearAbout}>
              ✕
            </button>
          )}
        </span>
        <span className="ask2-gap" />
        <span className="ask2-sends">sends: {sends}</span>
      </div>

      {showKey ? (
        <div className="ask2-body">
          <OwnKeySettings current={ownKey} onSave={onSaveKey} onRemove={onRemoveKey} onBack={() => setShowKey(false)} />
        </div>
      ) : (
        <div className="ask2-body">
          <div className="ask-log ask2-log" ref={logRef} role="log" aria-label="Conversation">
            {!privacyAccepted && (
              <div className="ask2-first">
                <p className="ask2-first__title">Stuck? Ask in your own words.</p>
                <p className="ask2-first__text">
                  It explains a step, gives hints without the answer, or quizzes you. The mentor&apos;s notes are always the real source.
                </p>
                <p className="ask2-first__label">WHAT IS SENT</p>
                <ul className="ask2-sent">
                  <li className="is-yes">Your question, and the step text and code you are on</li>
                  <li className="is-no">Your own notes, bookmarks and progress: never</li>
                  <li className="is-no">Your name or anything about you</li>
                </ul>
                <p className="ask2-notice">
                  Answers come from Google Gemini (free tier). Google may use what you send to improve its products, so don&apos;t type personal details.
                </p>
                <button ref={acceptRef} type="button" className="ask2-ok" onClick={onAcceptPrivacy}>
                  OK, start asking
                </button>
                <button type="button" className="ask2-ownkey" onClick={() => setShowKey(true)}>
                  Use my own Gemini key instead
                </button>
                <p className="ask2-muted">kept only in this browser</p>
              </div>
            )}

            {privacyAccepted && items.length === 0 && (
              <div className="ask2-suggest" aria-label="Suggested questions">
                {suggestions.map((s) => (
                  <button key={s} type="button" className="ask2-chip" disabled={pending} onClick={() => submit(s)}>
                    <MathText text={s} />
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
                source={source}
                hint={hintNumbers.get(item.id) ?? null}
                last={item.id === lastAnswerId}
                onRetry={onRetry}
                onNavigate={onNavigate}
                pending={pending}
                onOpenKey={ownKey ? null : () => setShowKey(true)}
                onSaveAnswer={onSaveAnswer}
                onAsk={submit}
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
            className="ask2-input"
            onSubmit={(e) => {
              e.preventDefault();
              submit(draft);
            }}
          >
            <div className="ask2-modes" role="radiogroup" aria-label="Mode">
              {(['explain', 'hint', 'quiz'] as const).map((m) => (
                <button key={m} type="button" role="radio" aria-checked={mode === m} className={`ask2-mode${mode === m ? ' is-on' : ''}`} onClick={() => onMode(m)}>
                  {MODE_LABEL[m]}
                </button>
              ))}
            </div>
            {attachment && <AttachmentCard attachment={attachment} onRemove={onClearAttachment} />}
            <div className="ask2-box">
              <label className="sr-only" htmlFor={`${titleId}-q`}>
                Your question for {ASSISTANT_NAME}
              </label>
              <textarea
                ref={inputRef}
                id={`${titleId}-q`}
                className="ask2-box__text"
                rows={2}
                maxLength={ASK_LIMITS.questionChars}
                placeholder={privacyAccepted ? PLACEHOLDER[mode] : 'Read the note above first'}
                value={draft}
                disabled={!privacyAccepted}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={onInputKey}
              />
              <button type="submit" className="ask2-send" disabled={!privacyAccepted || pending || draft.trim() === ''} aria-label={pending ? 'Waiting…' : 'Ask'}>
                ↑
              </button>
            </div>
            <p className="ask2-foot">
              Your own notes are never sent · Answers use Gemini (free tier) ·{' '}
              <button type="button" className="ask2-linkbtn" onClick={() => setShowKey(true)}>
                {ownKey ? 'your own key: change' : 'use my own key'}
              </button>
            </p>
          </form>
        </div>
      )}
    </div>
  );
}

interface ChatItemViewProps {
  item: ChatItem;
  review: boolean;
  search: string;
  source: AskSource | null;
  /** Hint only: this answer's number in the run (null: not a hint). */
  hint: number | null;
  /** The newest answer (its follow-ups and Next hint are offered). */
  last: boolean;
  pending: boolean;
  onRetry: AskPanelProps['onRetry'];
  onNavigate: () => void;
  onOpenKey: (() => void) | null;
  onSaveAnswer: (text: string) => void;
  onAsk: (question: string) => void;
}

function ChatItemView({ item, review, search, source, hint, last, pending, onRetry, onNavigate, onOpenKey, onSaveAnswer, onAsk }: ChatItemViewProps) {
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [helpful, setHelpful] = useState<boolean | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  switch (item.kind) {
    case 'user':
      return (
        <div className="ask-msg ask-msg--user ask2-user">
          <span className="sr-only">You: </span>
          {item.attachment && <AttachmentQuote attachment={item.attachment} />}
          {item.text}
        </div>
      );
    case 'answer': {
      const quiz = item.style === 'quiz' ? parseQuiz(item.text) : null;
      return (
        <div className="ask2-answer">
          <span className="ask2-answer__spark" aria-hidden="true">
            <SparkIcon size={14} />
          </span>
          <div className="ask-msg ask-msg--assistant ask2-answer__card">
            <span className="sr-only">{ASSISTANT_NAME}: </span>
            {hint !== null && (
              <p className="ask2-hintno">
                HINT {Math.min(hint, HINTS_PER_RUN)} OF {HINTS_PER_RUN}
              </p>
            )}
            {quiz ? (
              <div className="ask2-quiz">
                <p className="ask2-quiz__q">
                  <MathText text={quiz.q} bold />
                </p>
                {quiz.options.map((o, k) => (
                  <button
                    key={k}
                    type="button"
                    className={`predict__option ask2-quiz__opt${picked !== null && k === quiz.answer ? ' is-right' : ''}${picked === k && k !== quiz.answer ? ' is-wrong' : ''}`}
                    disabled={picked !== null}
                    onClick={() => setPicked(k)}
                  >
                    <span className="predict__letter" aria-hidden="true">
                      {String.fromCharCode(65 + k)}
                    </span>
                    <MathText text={o} className="predict__text" />
                    <span className="predict__mark">{picked !== null && k === quiz.answer ? '✓ Answer' : picked === k ? '✗ Your pick' : ''}</span>
                  </button>
                ))}
                {picked !== null && (
                  <p className={`ask2-quiz__why${picked === quiz.answer ? ' is-right' : ''}`}>
                    {picked === quiz.answer ? 'Right! ' : 'Not quite. '}
                    <MathText text={quiz.why} bold />
                  </p>
                )}
              </div>
            ) : (
              <ChatMarkdown text={item.text} links={item.links} search={search} onNavigate={onNavigate} />
            )}
            {/* source chips: the notes page it is based on, and the steps it points to */}
            {(source || item.links.length > 0) && (
              <p className="ask2-sources">
                {source && (
                  <Link to={source.path} className="ask2-source is-notes" onClick={onNavigate}>
                    📓 {source.label}
                  </Link>
                )}
                {item.links.slice(0, 3).map((l) => (
                  <Link key={`${l.lessonId}/${l.stepNumber}`} to={`/lesson/${l.lessonId}/${l.stepNumber}${search}`} className="ask2-source" onClick={onNavigate}>
                    ▶ {l.label}
                  </Link>
                ))}
              </p>
            )}
            {hint !== null && last && (
              <p className="ask2-hintbtns">
                <button type="button" className="ask2-hintnext" disabled={pending || hint >= HINTS_PER_RUN} onClick={() => onAsk('Next hint, please.')}>
                  Next hint
                </button>
                <button type="button" className="ask2-linkbtn" onClick={() => onAsk('✓ I got it, thanks.')}>
                  I got it ✓
                </button>
              </p>
            )}
            {quiz && last && picked !== null && (
              <p className="ask2-hintbtns">
                <button type="button" className="ask2-hintnext" disabled={pending} onClick={() => onAsk('Next question, please.')}>
                  Next question
                </button>
              </p>
            )}
            {!review && (
              <p className="ask2-actions">
                <span className="ask2-muted">Helpful?</span>
                <button type="button" className={`ask2-thumb${helpful === true ? ' is-on' : ''}`} aria-pressed={helpful === true} aria-label="Helpful" onClick={() => setHelpful(true)}>
                  👍
                </button>
                <button type="button" className={`ask2-thumb${helpful === false ? ' is-on' : ''}`} aria-pressed={helpful === false} aria-label="Not helpful" onClick={() => setHelpful(false)}>
                  👎
                </button>
                <span className="ask2-gap" />
                <button
                  type="button"
                  className="ask2-linkbtn"
                  onClick={() => {
                    void navigator.clipboard?.writeText(item.text).catch(() => undefined);
                    setCopied(true);
                  }}
                >
                  {copied ? 'Copied ✓' : 'Copy'}
                </button>
                <button
                  type="button"
                  className="ask2-linkbtn ask-save"
                  disabled={saved}
                  onClick={() => {
                    onSaveAnswer(item.text);
                    setSaved(true);
                  }}
                >
                  {saved ? 'Saved to My Notes ✓' : 'Save to My Notes'}
                </button>
              </p>
            )}
            {review && <p className="ask-msg__context">Context: {item.about.label}</p>}
          </div>
          {last && hint === null && !quiz && !pending && (
            <p className="ask2-follow" aria-label="Follow-up questions">
              {['Explain it more simply', 'Give me an example with N = 8'].map((f) => (
                <button key={f} type="button" className="ask2-chip" onClick={() => onAsk(f)}>
                  {f}
                </button>
              ))}
            </p>
          )}
        </div>
      );
    }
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
        <p className={`ask-msg ask-msg--notice${item.text.startsWith('✓') ? ' is-good' : ''}`} role={item.text.startsWith('✓') ? 'status' : 'alert'}>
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
