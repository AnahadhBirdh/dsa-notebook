// A theory page's blocks (docs/LEARN_MODE.md "Theory pages"), drawn with React (never raw HTML).
// ::notes shows the lesson step's notes lines exactly (from the lesson file, not copied), in the
// notes' style, with a "Class 6 · page 3 ↗" link; ::scene embeds the step's scene; ::playground a
// "Try it in the playground" button; ```cpp run blocks can be run; :::check is a small question.

import { Fragment, useState } from 'react';
import { Link } from 'react-router';
import { inline, type CheckBlock, type ConceptBlock } from '../../lib/conceptMarkdown';
import { learnStep } from '../../lib/learn';
import { loadLessons } from '../../lib/loadLessons';
import { runJob } from '../../playground/runner';
import { MathText } from '../lesson/MathText';
import { CodeBlock } from '../lesson/CodeBlock';
import { SceneView } from '../scenes/SceneView';

export function InlineText({ text }: { text: string }) {
  return (
    <>
      {inline(text).map((p, k) => {
        if (p.kind === 'bold') return <strong key={k}><MathText text={p.text} /></strong>;
        if (p.kind === 'code') return <code key={k}>{p.text}</code>;
        if (p.kind === 'link') {
          if (p.href.startsWith('#/')) return <Link key={k} to={p.href.slice(1)}>{p.text}</Link>;
          return /^https?:\/\//.test(p.href) ? <a key={k} href={p.href} target="_blank" rel="noreferrer">{p.text}</a> : <Fragment key={k}>{p.text}</Fragment>;
        }
        return <MathText key={k} text={p.text} />;
      })}
    </>
  );
}

/** Where a lesson step is: its class number, step number and page. */
function stepRef(lessonId: string, stepId: string) {
  const lesson = loadLessons().lessons.find((l) => l.id === lessonId);
  const steps = lesson?.sections.flatMap((s) => s.steps) ?? [];
  const k = steps.findIndex((s) => s.id === stepId);
  return lesson && k >= 0 ? { lesson, step: steps[k] as (typeof steps)[number], number: k + 1 } : null;
}

function NotesBlock({ lesson, step }: { lesson: string; step: string }) {
  const ref = stepRef(lesson, step);
  if (!ref) return null;
  return (
    <figure className="concept-notes">
      <div className="notes">
        {ref.step.notes.map((line, i) => (
          <p key={i} className="notes__line">
            <MathText text={line} />
          </p>
        ))}
      </div>
      <figcaption>
        <Link to={`/lesson/${lesson}/${ref.number}`}>
          Class {ref.lesson.classNumber} · page {ref.step.source.page} ↗
        </Link>{' '}
        <span className="concept-notes__label">from the class notes</span>
      </figcaption>
    </figure>
  );
}

function SceneBlock({ lesson, step }: { lesson: string; step: string }) {
  const scene = learnStep(lesson, step)?.scene;
  if (!scene) return null;
  return (
    <div className="concept-scene">
      <SceneView scene={scene} storeKey={`concept:${lesson}/${step}`} />
    </div>
  );
}

function RunBlock({ lang, code, expect }: { lang: string; code: string; expect: string | null }) {
  const [out, setOut] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const runIt = async () => {
    setBusy(true);
    const job = runJob({ source: code, entry: /\bint\s+main\s*\(/.test(code) ? 'main' : null, args: {}, lang: lang === 'c' ? 'c' : 'cpp' }, false);
    const r = await job.promise;
    setBusy(false);
    setOut(r.ok ? (r.value.error ? r.value.error.message : r.value.output) : r.message);
  };
  return (
    <div className="concept-run">
      <CodeBlock code={{ language: lang || 'cpp', content: code }} highlightLine={null} />
      <div className="concept-run__bar">
        <button type="button" className="checkpoint__btn is-primary" onClick={() => void runIt()} disabled={busy}>
          {busy ? 'Running…' : '▶ Run'}
        </button>
        {expect !== null && out === null && <span className="pg-muted">It prints: {expect}</span>}
      </div>
      {out !== null && (
        <pre className="pg-output__text" aria-live="polite">
          {out}
        </pre>
      )}
    </div>
  );
}

export function CheckWidget({ check }: { check: CheckBlock }) {
  const [choice, setChoice] = useState<number | null>(null);
  const thinking = /\(thinking\)\s*$/.test(check.q);
  const q = check.q.replace(/\s*\(thinking\)\s*$/, '');
  return (
    <div className="concept-check">
      <p className="concept-check__q">
        {thinking && <span className="concept-check__chip">Thinking</span>} <InlineText text={q} />
      </p>
      <div className="checkpoint__options" role="group" aria-label="Your answer">
        {check.options.map((o, k) => (
          <button
            key={o}
            type="button"
            className={`checkpoint__btn${choice !== null && k === check.correct ? ' is-right' : ''}${choice === k && k !== check.correct ? ' is-wrong' : ''}`}
            onClick={() => setChoice(k)}
            disabled={choice !== null}
          >
            <InlineText text={o} />
          </button>
        ))}
      </div>
      {choice !== null && (
        <p className="concept-check__why" aria-live="polite">
          <strong>{choice === check.correct ? 'Right!' : 'Not quite.'}</strong> <InlineText text={check.why} />
        </p>
      )}
    </div>
  );
}

export function ConceptBody({ blocks }: { blocks: ConceptBlock[] }) {
  return (
    <>
      {blocks.map((b, k) => {
        switch (b.kind) {
          case 'heading':
            return b.level === 2 ? (
              <h2 key={k} id={`c-${b.id}`} className="concept__h2">
                {b.text}
              </h2>
            ) : (
              <h3 key={k} id={`c-${b.id}`} className="concept__h3">
                <MathText text={b.text} />
              </h3>
            );
          case 'para':
            return (
              <p key={k}>
                <InlineText text={b.text} />
              </p>
            );
          case 'list': {
            const items = b.items.map((it, j) => (
              <li key={j}>
                <InlineText text={it} />
              </li>
            ));
            return b.ordered ? <ol key={k}>{items}</ol> : <ul key={k}>{items}</ul>;
          }
          case 'quote':
            return (
              <blockquote key={k} className="concept-quote">
                <InlineText text={b.text} />
              </blockquote>
            );
          case 'table':
            return (
              <div key={k} className="concept-table">
                <table>
                  <thead>
                    <tr>
                      {b.head.map((h, j) => (
                        <th key={j} scope="col">
                          <InlineText text={h} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, j) => (
                      <tr key={j}>
                        {r.map((c, i) => (
                          <td key={i}>
                            <InlineText text={c} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case 'code':
            return b.run ? <RunBlock key={k} lang={b.lang} code={b.code} expect={b.expect} /> : <CodeBlock key={k} code={{ language: b.lang || 'cpp', content: b.code }} highlightLine={null} />;
          case 'notes':
            return <NotesBlock key={k} lesson={b.lesson} step={b.step} />;
          case 'scene':
            return <SceneBlock key={k} lesson={b.lesson} step={b.step} />;
          case 'playground': {
            const ref = stepRef(b.lesson, b.step);
            return ref ? (
              <p key={k}>
                <Link className="try-it" to={`/playground/${b.lesson}/${ref.number}`}>
                  <span>✏️ Try it in the playground</span>
                </Link>
              </p>
            ) : null;
          }
          case 'check':
            return b.check ? <CheckWidget key={k} check={b.check} /> : null;
          case 'note':
            return (
              <aside key={k} className="concept-tip">
                <strong>Remember</strong> <InlineText text={b.text} />
              </aside>
            );
        }
      })}
    </>
  );
}
