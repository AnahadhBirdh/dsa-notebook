// The "Ask Satya" assistant: the button (top-right of the header) + the panel (docs/AI_ASSISTANT.md).
// It owns the conversation (per lesson / playground, in memory) and sends questions.
//
// How the panel knows what it is about: the page passes `about` on every render: on a lesson page
// the CURRENT lesson and step number (from the URL); on the playground the step the code came from
// (or "the playground"). The context chip shows it, and each question is sent with it: the server
// then builds the context for exactly that step.
//
// "Ask about a selection, my code, or an error": anything on the page can open the panel through
// assistantBus.openAsk with an attachment (a selected piece of code, the student's code, an error).
//
// Bring your own key: if the student saved their own Gemini key, questions go from the browser
// straight to Google with it (src/lib/ownKeyClient.ts); otherwise to /api/ask (the app's key).
//
// Keyboard: "/" opens the panel (not while typing in a field), Escape closes it.

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { ASSISTANT_NAME, STORAGE_KEYS } from '../../config';
import { loadLessons } from '../../lib/loadLessons';
import { loadOwnKey, removeOwnKey, saveOwnKey, type OwnKey } from '../../lib/ownKey';
import { askQuestion } from '../../lib/ownKeyClient';
import { isReviewSearch } from '../../lib/reviewMode';
import { readStorage, writeStorage } from '../../lib/storage';
import { addQuote } from '../../user/actions';
import { useUser } from '../../user/context';
import { onAsk } from './assistantBus';
import { AskButton } from './AskButton';
import { AskPanel } from './AskPanel';
import { SLOW_DOWN_TEXT } from './assistantText';
import { getConversation, historyFor, nextItemId, setConversation, type AskedAbout, type Attachment, type ChatItem } from './chatStore';

const PHONE = '(max-width: 640px)';

export interface AskAbout extends AskedAbout {
  /** The context chip: "About: Class 1 · step 20 · Code: countFactorsOpt". */
  chip: string;
  /** Which conversation (in memory) this page continues. */
  conversation: string;
  /** The step's key for "Save to my notes" (none: saved to a free page). */
  stepKey?: string;
}

interface AskAssistantProps {
  about: AskAbout;
  /** Attached to every question typed in the panel (the playground: the student's current code). */
  defaultAttachment?: () => Attachment;
}

export function AskAssistant({ about, defaultAttachment }: AskAssistantProps) {
  const { search } = useLocation();
  const review = isReviewSearch(search);
  const reduceMotion = useReducedMotion();
  const key = about.conversation;
  const [open, setOpen] = useState(false);
  const user = useUser();
  const [items, setItems] = useState<ChatItem[]>(() => getConversation(key));
  const [pending, setPending] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(() => readStorage(STORAGE_KEYS.assistantPrivacy) === '1');
  const [ownKey, setOwnKey] = useState<OwnKey | null>(loadOwnKey);
  /** Something attached to the next question (a selection…), and the text to start the box with. */
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [prefill, setPrefill] = useState<{ text: string; key: number }>({ text: '', key: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const pendingRef = useRef(false);
  const mounted = useRef(true);
  const returnFocus = useRef(false);
  const aboutRef = useRef(about);
  useEffect(() => {
    aboutRef.current = about;
  });

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  /** Changes this conversation; still recorded if the reader has left the page. */
  const update = useCallback(
    (change: (items: ChatItem[]) => ChatItem[]) => {
      const next = change(getConversation(key));
      setConversation(key, next);
      if (mounted.current) setItems(next);
    },
    [key],
  );

  const send = useCallback(
    async (question: string, asked: AskedAbout, extra?: Attachment) => {
      if (pendingRef.current) return; // one question at a time
      pendingRef.current = true;
      setPending(true);
      const history = historyFor(getConversation(key));
      const userId = nextItemId();
      const sentWith = extra ?? defaultAttachment?.();
      update((list) => [...list, { id: userId, kind: 'user', text: question, about: asked, attachment: extra }]);
      setAttachment(null);

      const result = await askQuestion({ question, lessonId: asked.lessonId, stepNumber: asked.stepNumber, history, ...sentWith }, ownKey, {
        lessons: loadLessons().lessons,
      });

      pendingRef.current = false;
      if (mounted.current) setPending(false);
      const id = nextItemId();
      const item: ChatItem =
        result.kind === 'answer'
          ? { id, kind: 'answer', text: result.answer, links: result.links, about: asked }
          : result.kind === 'fallback'
            ? { id, kind: 'fallback', reason: result.reason, query: question, about: asked }
            : result.kind === 'slow-down'
              ? { id, kind: 'notice', text: SLOW_DOWN_TEXT }
              : result.kind === 'invalid'
                ? { id, kind: 'notice', text: result.message }
                : { id, kind: 'error', retry: { question, about: asked, userId, attachment: extra } };
      update((list) => [...list, item]);
    },
    [key, ownKey, update, defaultAttachment],
  );

  const retry = (item: Extract<ChatItem, { kind: 'error' }>) => {
    update((list) => list.filter((i) => i.id !== item.id && i.id !== item.retry.userId));
    void send(item.retry.question, item.retry.about, item.retry.attachment);
  };

  // Opened from elsewhere on the page: "Ask about this" on a selection, "Ask about my code / this error".
  useEffect(
    () =>
      onAsk((request) => {
        setOpen(true);
        const a = aboutRef.current;
        if (request.send && privacyAccepted && !pendingRef.current) {
          void send(request.question, { lessonId: a.lessonId, stepNumber: a.stepNumber, label: a.label }, request.attachment);
          return;
        }
        setAttachment(request.attachment);
        setPrefill((p) => ({ text: request.question, key: p.key + 1 }));
      }),
    [privacyAccepted, send],
  );

  // Opened from a review item "Ask Satya AI" (…?ask=doubt): ready to type the doubt.
  const askedFromLink = useRef(false);
  useEffect(() => {
    if (askedFromLink.current || new URLSearchParams(search).get('ask') !== 'doubt') return;
    askedFromLink.current = true;
    setOpen(true);
    setPrefill((p) => ({ text: 'I have a doubt about this step: ', key: p.key + 1 }));
  }, [search]);

  const close = useCallback(() => {
    returnFocus.current = true;
    setOpen(false);
  }, []);

  // Back to the Ask button after closing (it is hidden while the panel is open).
  useEffect(() => {
    if (!open && returnFocus.current) {
      returnFocus.current = false;
      buttonRef.current?.focus();
    }
  }, [open]);

  // "/" opens, Escape closes.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && open) {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== '/' || open || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      event.preventDefault();
      setOpen(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, close]);

  // Phones: the panel is full screen, so the page behind it should not scroll.
  useEffect(() => {
    if (!open) return;
    document.body.classList.add('ask-open');
    return () => document.body.classList.remove('ask-open');
  }, [open]);

  // Following a link on a phone closes the full-screen panel so the step is visible.
  const onNavigate = useCallback(() => {
    if (window.matchMedia(PHONE).matches) close();
  }, [close]);

  return (
    <>
      <AskButton ref={buttonRef} hidden={open} onClick={() => setOpen(true)} />
      <AnimatePresence>
        {open && (
          <motion.aside
            key="ask-panel"
            className="ask-panel"
            role="dialog"
            aria-label={`${ASSISTANT_NAME}, AI helper`}
            initial={reduceMotion ? { opacity: 0 } : { x: '100%' }}
            animate={reduceMotion ? { opacity: 1 } : { x: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { x: '100%' }}
            transition={{ duration: reduceMotion ? 0.01 : 0.28, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <AskPanel
              aboutText={about.chip}
              items={items}
              pending={pending}
              privacyAccepted={privacyAccepted}
              review={review}
              search={search}
              attachment={attachment}
              onClearAttachment={() => setAttachment(null)}
              prefill={prefill}
              onAcceptPrivacy={() => {
                writeStorage(STORAGE_KEYS.assistantPrivacy, '1');
                setPrivacyAccepted(true);
              }}
              onSend={(question) => void send(question, { lessonId: about.lessonId, stepNumber: about.stepNumber, label: about.label }, attachment ?? undefined)}
              onRetry={retry}
              onSaveAnswer={(text) =>
                user.update((d) => addQuote(d, { text, from: 'ai', stepKey: about.stepKey ?? '' }, `Saved from ${ASSISTANT_NAME}`).data)
              }
              onClose={close}
              onNavigate={onNavigate}
              ownKey={ownKey}
              onSaveKey={(own) => {
                const saved = saveOwnKey(own);
                setOwnKey(saved ? loadOwnKey() : null);
                return saved;
              }}
              onRemoveKey={() => {
                removeOwnKey();
                setOwnKey(null);
              }}
            />
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
