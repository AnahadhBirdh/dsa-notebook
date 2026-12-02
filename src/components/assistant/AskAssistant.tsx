// The "Ask" AI assistant on a lesson page: the button (top-right of the header) + the panel
// (docs/AI_ASSISTANT.md). It owns the conversation (per lesson, in memory) and sends questions.
//
// How the panel knows which step it is about: LessonPage passes the CURRENT lesson and step number
// (from the URL) on every render. The context chip shows them, and each question is sent with the
// step it was asked on: the server then builds the context for exactly that step.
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
import { AskButton } from './AskButton';
import { AskPanel } from './AskPanel';
import { SLOW_DOWN_TEXT } from './assistantText';
import { getConversation, historyFor, nextItemId, setConversation, type AskedAbout, type ChatItem } from './chatStore';

const PHONE = '(max-width: 640px)';

interface AskAssistantProps {
  lessonId: string;
  classNumber: number;
  stepNumber: number;
  stepTitle: string;
}

export function AskAssistant({ lessonId, classNumber, stepNumber, stepTitle }: AskAssistantProps) {
  const { search } = useLocation();
  const review = isReviewSearch(search);
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<ChatItem[]>(() => getConversation(lessonId));
  const [pending, setPending] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(() => readStorage(STORAGE_KEYS.assistantPrivacy) === '1');
  const [ownKey, setOwnKey] = useState<OwnKey | null>(loadOwnKey);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const pendingRef = useRef(false);
  const mounted = useRef(true);
  const returnFocus = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  /** Changes this lesson's conversation; still recorded if the reader has left the lesson. */
  const update = useCallback(
    (change: (items: ChatItem[]) => ChatItem[]) => {
      const next = change(getConversation(lessonId));
      setConversation(lessonId, next);
      if (mounted.current) setItems(next);
    },
    [lessonId],
  );

  const send = useCallback(
    async (question: string, about: AskedAbout) => {
      if (pendingRef.current) return; // one question at a time
      pendingRef.current = true;
      setPending(true);
      const history = historyFor(getConversation(lessonId));
      const userId = nextItemId();
      update((list) => [...list, { id: userId, kind: 'user', text: question, about }]);

      const result = await askQuestion({ question, lessonId, stepNumber: about.stepNumber, history }, ownKey, {
        lessons: loadLessons().lessons,
      });

      pendingRef.current = false;
      if (mounted.current) setPending(false);
      const id = nextItemId();
      const item: ChatItem =
        result.kind === 'answer'
          ? { id, kind: 'answer', text: result.answer, links: result.links, about }
          : result.kind === 'fallback'
            ? { id, kind: 'fallback', reason: result.reason, query: question, about }
            : result.kind === 'slow-down'
              ? { id, kind: 'notice', text: SLOW_DOWN_TEXT }
              : result.kind === 'invalid'
                ? { id, kind: 'notice', text: result.message }
                : { id, kind: 'error', retry: { question, about, userId } };
      update((list) => [...list, item]);
    },
    [lessonId, ownKey, update],
  );

  const retry = (item: Extract<ChatItem, { kind: 'error' }>) => {
    update((list) => list.filter((i) => i.id !== item.id && i.id !== item.retry.userId));
    void send(item.retry.question, item.retry.about);
  };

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
              aboutText={`About: Class ${classNumber} · step ${stepNumber} · ${stepTitle}`}
              items={items}
              pending={pending}
              privacyAccepted={privacyAccepted}
              review={review}
              search={search}
              onAcceptPrivacy={() => {
                writeStorage(STORAGE_KEYS.assistantPrivacy, '1');
                setPrivacyAccepted(true);
              }}
              onSend={(question) => void send(question, { classNumber, stepNumber })}
              onRetry={retry}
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
