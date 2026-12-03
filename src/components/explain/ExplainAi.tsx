// "Explain my code", In plain words (docs/EXPLAIN_MY_CODE.md 8): optional. Sends the code and the
// facts the app computed (code map, patterns, complexity, warnings) to /api/ask with mode "explain"
// only when the student presses the button (privacy note first, as in docs/AI_ASSISTANT.md). The
// answer is labelled "AI explanation: can make mistakes"; if the AI is unavailable, nothing more is
// shown: the computed sections above already explain the code.

import { useState } from 'react';
import { ASK_LIMITS, ASSISTANT_NAME, STORAGE_KEYS } from '../../config';
import { PLAYGROUND_LESSON } from '../../lib/assistantContext';
import { explainFacts, type Explanation } from '../../lib/explain/explain';
import { loadLessons } from '../../lib/loadLessons';
import { askQuestion } from '../../lib/ownKeyClient';
import { loadOwnKey } from '../../lib/ownKey';
import { readStorage, writeStorage } from '../../lib/storage';
import { ChatMarkdown } from '../assistant/ChatMarkdown';

export function ExplainAi({ explanation, code }: { explanation: Explanation; code: string }) {
  const [privacy, setPrivacy] = useState(() => readStorage(STORAGE_KEYS.assistantPrivacy) === '1');
  const [notice, setNotice] = useState(false);
  const [state, setState] = useState<{ kind: 'idle' } | { kind: 'asking' } | { kind: 'answer'; text: string } | { kind: 'none'; text: string }>({ kind: 'idle' });
  const tooLong = code.length > ASK_LIMITS.codeChars;

  const ask = async () => {
    setState({ kind: 'asking' });
    const result = await askQuestion(
      {
        question: 'Please explain my code in plain words.',
        lessonId: PLAYGROUND_LESSON,
        stepNumber: 0,
        history: [],
        code,
        mode: 'explain',
        facts: explainFacts(explanation),
      },
      loadOwnKey(),
      { lessons: loadLessons().lessons },
    );
    if (result.kind === 'answer') setState({ kind: 'answer', text: result.answer });
    else setState({ kind: 'none', text: result.kind === 'slow-down' ? 'Too many questions at once: wait a minute and try again.' : '' });
  };

  return (
    <section className="ex-section ex-ai" aria-labelledby="ex-ai-title">
      <h2 id="ex-ai-title" className="ex-h2">
        In plain words (optional)
      </h2>
      {state.kind === 'answer' && (
        <div className="pr-ai__hint">
          <p className="pr-ai__label">AI explanation: can make mistakes · {ASSISTANT_NAME} · not your mentor</p>
          <ChatMarkdown text={state.text} links={[]} search="" onNavigate={() => {}} />
        </div>
      )}
      {notice ? (
        <div className="pr-ai__privacy">
          <p>
            <strong>Before you ask:</strong> your code and the facts above are sent to Google&apos;s Gemini AI (free tier). Google may use them to improve its
            products. <strong>Don&apos;t type personal information</strong>. Answers are written by an AI and can be wrong.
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
        state.kind !== 'answer' && (
          <button type="button" className="pr-btn is-ai" onClick={() => (privacy ? void ask() : setNotice(true))} disabled={state.kind === 'asking' || tooLong}>
            {state.kind === 'asking' ? 'Asking…' : `✦ Ask ${ASSISTANT_NAME} to explain in plain words`}
          </button>
        )
      )}
      <p className="pr-muted" role="status" aria-live="polite">
        {tooLong ? `Code longer than ${ASK_LIMITS.codeChars} characters can't be sent.` : state.kind === 'none' ? state.text : ''}
      </p>
      <p className="pr-muted ex-ai__privacy">Your code stays in your browser unless you press this button.</p>
    </section>
  );
}
