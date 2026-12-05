// "Ask Satya Sir for a hint" (docs/PRACTICE.md "Satya Sir hints"): one AI hint that moves the
// student one step forward, never the full solution. The server finds the question by its id; for a
// code question the student's code and last verdict go too. At most 3 AI hints per question per day
// ("2 of 3 left"). If the AI can't answer, the next written hint is shown instead.
// Same privacy notice and "AI helper · not your mentor" label as the Ask panel.

import { useState } from 'react';
import { ASSISTANT_NAME, STORAGE_KEYS } from '../../config';
import { practiceFinder } from '../../lib/assistantContext';
import { loadLessons } from '../../lib/loadLessons';
import { askQuestion } from '../../lib/ownKeyClient';
import { loadOwnKey } from '../../lib/ownKey';
import { lastVerdict } from '../../lib/practice/lastVerdict';
import { loadPractice } from '../../lib/practice/load';
import { getPractice, progressOf } from '../../lib/practice/progress';
import { findStep } from '../../lib/practice/steps';
import { readStorage, writeStorage } from '../../lib/storage';
import { today } from '../../user/model';
import type { Question } from '../../types/practice';
import { ChatMarkdown } from '../assistant/ChatMarkdown';

export const AI_HINTS_PER_DAY = 3;

function usedToday(id: string): number {
  try {
    const raw = JSON.parse(readStorage(STORAGE_KEYS.practiceAiHints) ?? 'null') as { day?: string; counts?: Record<string, number> } | null;
    return raw?.day === today() ? (raw.counts?.[id] ?? 0) : 0;
  } catch {
    return 0;
  }
}

function countOne(id: string): void {
  let counts: Record<string, number> = {};
  try {
    const raw = JSON.parse(readStorage(STORAGE_KEYS.practiceAiHints) ?? 'null') as { day?: string; counts?: Record<string, number> } | null;
    if (raw?.day === today() && raw.counts) counts = raw.counts;
  } catch {
    counts = {};
  }
  counts[id] = (counts[id] ?? 0) + 1;
  writeStorage(STORAGE_KEYS.practiceAiHints, JSON.stringify({ day: today(), counts }));
}

export function AiHint({ q, onFallback }: { q: Question; lessonTitle: string; onFallback: (() => void) | null }) {
  const [used, setUsed] = useState(() => usedToday(q.id));
  const [privacy, setPrivacy] = useState(() => readStorage(STORAGE_KEYS.assistantPrivacy) === '1');
  const [notice, setNotice] = useState(false);
  const [asking, setAsking] = useState(false);
  const [hints, setHints] = useState<string[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const left = AI_HINTS_PER_DAY - used;

  const ask = async () => {
    // the lesson step the hint is anchored to: the question's first topic
    const anchor = q.topics.map((t) => findStep(`${t.lesson}/${t.step}`)).find(Boolean);
    if (!anchor) return;
    setAsking(true);
    setNote(null);
    const bank = loadPractice();
    const lessons = loadLessons().lessons;
    const draft = q.kind === 'code' ? (progressOf(getPractice(), q.id).draft ?? q.code.starter) : undefined;
    const verdict = lastVerdict(q.id);
    const result = await askQuestion(
      {
        question: hints.length ? 'Please give me one more hint (not the solution).' : 'Please give me one hint for this practice question (not the solution).',
        lessonId: anchor.lesson.id,
        stepNumber: anchor.number,
        history: hints.map((h, k) => [{ role: 'user' as const, text: k === 0 ? 'Please give me one hint.' : 'One more hint, please.' }, { role: 'assistant' as const, text: h }]).flat(),
        mode: 'hint',
        practiceId: q.id,
        ...(draft !== undefined ? { code: draft.slice(0, 4000) } : {}),
        ...(verdict ? { verdict: verdict.slice(0, 500) } : {}),
      },
      loadOwnKey(),
      { lessons, findPractice: practiceFinder(bank.files, lessons) },
    );
    setAsking(false);
    if (result.kind === 'answer') {
      countOne(q.id);
      setUsed((u) => u + 1);
      setHints((h) => [...h, result.answer]);
      return;
    }
    // the AI can't answer: the next written hint instead
    if (onFallback) {
      onFallback();
      setNote(`${ASSISTANT_NAME} isn't available right now, so here is the next written hint.`);
    } else setNote(result.kind === 'slow-down' ? 'Too many questions at once: wait a minute and try again.' : `${ASSISTANT_NAME} isn't available right now. Try the solution, or ask again later.`);
  };

  return (
    <div className="pr-ai">
      {hints.map((h, k) => (
        <div key={k} className="pr-ai__hint">
          <p className="pr-ai__label">{ASSISTANT_NAME} · AI helper · not your mentor · can make mistakes</p>
          <ChatMarkdown text={h} links={[]} search="" onNavigate={() => {}} />
        </div>
      ))}
      {notice ? (
        <div className="pr-ai__privacy">
          <p>
            <strong>Before you ask:</strong> the question (and your code) are sent to Google&apos;s Gemini AI (free tier). Google may use them to
            improve its products. <strong>Don&apos;t type personal information</strong>. Answers are written by an AI and can be wrong.
          </p>
          <button
            type="button"
            className="pr-btn"
            onClick={() => {
              writeStorage(STORAGE_KEYS.assistantPrivacy, '1');
              setPrivacy(true);
              setNotice(false);
              void ask();
            }}
          >
            I understand: ask
          </button>
        </div>
      ) : (
        <button type="button" className="pr-btn is-ai" onClick={() => (privacy ? void ask() : setNotice(true))} disabled={asking || left <= 0}>
          <span>{asking ? 'Asking…' : `✦ Ask ${ASSISTANT_NAME} for a hint`}</span> <span className="pr-ai__left">({Math.max(0, left)} of {AI_HINTS_PER_DAY} left today)</span>
        </button>
      )}
      <p className="pr-muted" role="status" aria-live="polite">
        {note ?? (left <= 0 ? 'No AI hints left for this question today: try the written hints or the solution.' : '')}
      </p>
    </div>
  );
}
