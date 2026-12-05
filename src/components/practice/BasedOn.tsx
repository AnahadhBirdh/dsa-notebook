// The "Based on" box (docs/PRACTICE.md, the most important part of a question): one chip per lesson
// step the question is built on, in study order, with ✓ when the student has seen that step.
// A chip opens the REAL lesson step in a side drawer (full-screen sheet on phones): its notes,
// diagram with its animation and code, with "Open full lesson" and "Back to the question".

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { CodeHighlightContext, type CodeHighlight, type CodeLine } from '../../lib/codeHighlight';
import { useLessonProgress } from '../../lib/progress';
import { findStep, type FoundStep } from '../../lib/practice/steps';
import type { VariableRow } from '../../lib/variables';
import type { TopicRef } from '../../types/practice';
import { CodeDock } from '../lesson/CodeDock';
import { DiagramPanel } from '../lesson/DiagramPanel';
import { ExtraBox } from '../lesson/ExtraBox';
import { MathText } from '../lesson/MathText';

export function BasedOn({ topics }: { topics: TopicRef[] }) {
  const [open, setOpen] = useState<FoundStep | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const found = topics.map((t) => findStep(`${t.lesson}/${t.step}`));
  return (
    <section className="pr-based" aria-labelledby="pr-based-title">
      <h2 id="pr-based-title" className="pr-based__title">
        Based on
      </h2>
      <p className="pr-based__hint">Study these lesson steps first (in this order). Tap one to see it here.</p>
      <ul className="pr-based__chips">
        {found.map((f, k) =>
          f ? (
            <li key={k}>
              <TopicChip
                found={f}
                onOpen={(btn) => {
                  opener.current = btn;
                  setOpen(f);
                }}
              />
            </li>
          ) : null,
        )}
      </ul>
      {open && (
        <StepDrawer
          found={open}
          onClose={() => {
            setOpen(null);
            opener.current?.focus();
          }}
        />
      )}
    </section>
  );
}

function TopicChip({ found, onOpen }: { found: FoundStep; onOpen: (button: HTMLButtonElement) => void }) {
  const progress = useLessonProgress(found.lesson.id);
  const seen = progress.seen.includes(found.step.id);
  return (
    <button type="button" className={`pr-chip${seen ? ' is-seen' : ''}`} onClick={(e) => onOpen(e.currentTarget)}>
      {seen && (
        <span className="pr-chip__tick" aria-label="seen">
          ✓
        </span>
      )}
      <span>
        Class {found.lesson.classNumber} › <MathText text={found.step.title} />
      </span>
      {!seen && <span className="pr-chip__new">not studied yet</span>}
    </button>
  );
}

/** The lesson step, as the lesson page draws it (notes, diagram + animation, code + Variables). */
export function StepDrawer({ found, onClose, backLabel = '← Back to the question' }: { found: FoundStep; onClose: () => void; backLabel?: string }) {
  const { lesson, step, number } = found;
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    back.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // the code line + Variables that the step's diagram drives (like the lesson page)
  const [line, setLineState] = useState<CodeLine>(null);
  const [variables, setVariablesState] = useState<VariableRow[] | null>(null);
  const setLine = useCallback((l: CodeLine) => setLineState(l), []);
  const setVariables = useCallback((v: VariableRow[] | null) => setVariablesState(v), []);
  const highlight = useMemo<CodeHighlight>(() => ({ line, setLine, variables, setVariables }), [line, setLine, variables, setVariables]);

  return (
    <div className="pr-drawer-backdrop" onClick={onClose}>
      <aside className="pr-drawer" role="dialog" aria-modal="true" aria-labelledby="pr-drawer-title" onClick={(e) => e.stopPropagation()}>
        <div className="pr-drawer__bar">
          <button ref={back} type="button" className="pr-btn is-main" onClick={onClose}>
            {backLabel}
          </button>
          <Link className="pr-btn" to={`/lesson/${lesson.id}/${number}`}>
            Open full lesson
          </Link>
        </div>
        <p className="pr-drawer__where">
          Class {lesson.classNumber} · step {number} · {lesson.title}
        </p>
        <h2 id="pr-drawer-title" className="pr-drawer__title">
          <MathText text={step.title} />
        </h2>
        <CodeHighlightContext.Provider value={highlight}>
          <div className={step.code ? 'lesson-stage pr-drawer__stage' : 'pr-drawer__stage'}>
            <DiagramPanel key={step.id} lesson={lesson} step={step} />
            {step.code && <CodeDock code={step.code} />}
          </div>
        </CodeHighlightContext.Provider>
        {step.notes.length > 0 && (
          <div className="notes">
            {step.notes.map((n, k) => (
              <p key={k} className="notes__line">
                <MathText text={n} />
              </p>
            ))}
          </div>
        )}
        {step.extra && <ExtraBox lines={step.extra.map((x) => (typeof x === 'string' ? x : x.text))} />}
        <p className="pr-muted">Class {lesson.classNumber} · page {step.source.page}</p>
      </aside>
    </div>
  );
}
