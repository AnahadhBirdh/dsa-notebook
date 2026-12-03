// "Explain my code": the sections under the animation (docs/EXPLAIN_MY_CODE.md 4-7):
//   complexity card, "Learn this" (pattern cards; lesson steps open in the Practice side drawer),
//   "Things to check" (facts only), "Practise this" (up to 3 questions whose skills match).

import { useRef, useState } from 'react';
import { Link } from 'react-router';
import type { Explanation } from '../../lib/explain/explain';
import { practiceFor } from '../../lib/explain/practise';
import { findStep, type FoundStep } from '../../lib/practice/steps';
import type { TargetInfo } from '../playground/ComplexityPanel';
import { AnalysisView } from '../playground/ComplexityPanel';
import { StepDrawer } from '../practice/BasedOn';
import { GuideText } from '../guide/GuideText';
import { MathText } from '../lesson/MathText';

export function ComplexityCard({ explanation, targets, code }: { explanation: Explanation; targets: TargetInfo | null; code: string }) {
  const a = explanation.analysis;
  return (
    <section className="ex-section" aria-labelledby="ex-cx-title">
      <h2 id="ex-cx-title" className="ex-h2">
        Time and space
      </h2>
      {a ? <AnalysisView a={a} targets={targets} code={code} /> : <p className="pg-muted">The complexity could not be worked out for this code.</p>}
    </section>
  );
}

/** A lesson step link that opens the step in the side drawer (like Practice's "Based on"). */
function LessonChip({ stepKey, onOpen }: { stepKey: string; onOpen: (found: FoundStep, button: HTMLButtonElement) => void }) {
  const found = findStep(stepKey);
  if (!found) return null;
  return (
    <button type="button" className="pr-chip" onClick={(e) => onOpen(found, e.currentTarget)}>
      <span>
        Class {found.lesson.classNumber} › <MathText text={found.step.title} />
      </span>
    </button>
  );
}

function useDrawer() {
  const [open, setOpen] = useState<FoundStep | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const onOpen = (found: FoundStep, button: HTMLButtonElement) => {
    opener.current = button;
    setOpen(found);
  };
  const drawer = open ? (
    <StepDrawer
      found={open}
      backLabel="← Back to my code"
      onClose={() => {
        setOpen(null);
        opener.current?.focus();
      }}
    />
  ) : null;
  return { onOpen, drawer };
}

export function LearnThis({ explanation }: { explanation: Explanation }) {
  const { onOpen, drawer } = useDrawer();
  if (explanation.patterns.length === 0) return null;
  return (
    <section className="ex-section" aria-labelledby="ex-learn-title">
      <h2 id="ex-learn-title" className="ex-h2">
        Patterns found → Learn this
      </h2>
      <ul className="ex-learn">
        {explanation.patterns.map((p) => (
          <li key={p.id} className="ex-learn__card">
            <p className="ex-learn__name">
              {p.info.name} <span className="ex-learn__lines">line{p.lines.length > 1 ? 's' : ''} {p.lines.join(', ')}</span>
            </p>
            <p className="ex-learn__explain">
              <GuideText text={p.info.explain} />
            </p>
            {p.info.links.length > 0 ? (
              <div className="pr-based__chips">
                {p.info.links.map((l) => (
                  <LessonChip key={l} stepKey={l} onOpen={onOpen} />
                ))}
              </div>
            ) : (
              <p className="pg-muted">The lesson on this comes later in the course.</p>
            )}
          </li>
        ))}
      </ul>
      {drawer}
    </section>
  );
}

export function ThingsToCheck({ explanation }: { explanation: Explanation }) {
  const { onOpen, drawer } = useDrawer();
  if (explanation.checks.length === 0) return null;
  return (
    <section className="ex-section" aria-labelledby="ex-check-title">
      <h2 id="ex-check-title" className="ex-h2">
        Things to check
      </h2>
      <ul className="ex-checks">
        {explanation.checks.map((c, k) => (
          <li key={k} className="ex-check">
            <p>
              <span aria-hidden="true">⚠ </span>
              <GuideText text={c.text} />
            </p>
            {c.links.length > 0 && (
              <div className="pr-based__chips">
                {c.links.map((l) => (
                  <LessonChip key={l} stepKey={l} onOpen={onOpen} />
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
      {drawer}
    </section>
  );
}

export function PractiseThis({ explanation, exclude }: { explanation: Explanation; exclude: string | null }) {
  const list = practiceFor(explanation, exclude);
  if (list.length === 0) return null;
  return (
    <section className="ex-section" aria-labelledby="ex-practise-title">
      <h2 id="ex-practise-title" className="ex-h2">
        Practise this
      </h2>
      <ul className="ex-practise">
        {list.map((q) => (
          <li key={q.id}>
            <Link to={`/practice/${q.id}`} className="pr-steplink">
              🎯 <MathText text={q.title} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
