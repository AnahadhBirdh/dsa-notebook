import { useContext } from 'react';
import type { Section } from '../../types/lesson';
import { Help } from '../layout/Help';
import { GlossaryContext } from '../../lib/glossaryContext';

export function VariableMeaning({ name }: { name: string }) {
  const terms = useContext(GlossaryContext);
  const entry = terms.find(({ term }) => term === name) ?? terms.find(({ term }) => (
    term.toLowerCase() === 'round' ? /^round\b/i.test(name) : name.startsWith(`${term} `) || name.startsWith(`${term}/`)
  ));
  return entry ? <Help label={name} text={entry.meaning} /> : null;
}

export function LessonContext({ section, open }: { section: Section; open: boolean }) {
  const goal = section.goal;
  return (
    <div className="lesson-context">
      {goal && goal.kind !== 'about' && <p className="lesson-goal" tabIndex={0} data-scroll-x title={goal.text}>
        <strong>{goal.kind === 'problem' ? 'Problem' : 'Idea'}</strong>{': '}{goal.text}
      </p>}
      {Boolean(section.glossary?.length) && (
        <details className="lesson-glossary" open={open}>
          <summary>Variables ⓘ</summary>
          <p tabIndex={0} data-scroll-x aria-label="Variable meanings">{section.glossary?.map(({ term, meaning }) => `${term} = ${meaning}`).join(' · ')}</p>
        </details>
      )}
    </div>
  );
}
