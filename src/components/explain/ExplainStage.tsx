// "Explain my code": the animation (docs/EXPLAIN_MY_CODE.md "The animation"), in the lessons'
// layout: picture, narration and controls with the code and Variables beside them (one card on
// desktop). A chapter bar follows the code map, with ⏮ / ⏭ chapter buttons. Each frame is ONE trace
// event: the picture, the narration, the highlighted line and the Variables all show that event.

import { useEffect, useMemo, useRef } from 'react';
import { CodeHighlightContext, type CodeHighlight } from '../../lib/codeHighlight';
import type { Explanation } from '../../lib/explain/explain';
import { pictureFacts, type PictureFacts } from '../../lib/explain/picture';
import type { Program } from '../../playground/ast';
import { AnimatedDiagram } from '../diagrams/animation/AnimatedDiagram';
import { useFrames } from '../diagrams/animation/useFrames';
import { CodeDock } from '../lesson/CodeDock';
import { LessonStage } from '../lesson/LessonStage';
import { ExplainPicture } from './ExplainPicture';

interface Props {
  explanation: Explanation;
  program: Program;
  entry: string;
  code: string;
  /** Changes for every new explanation: the animation starts over. */
  runKey: string;
  /** A code-map card asked to jump to this frame. */
  jump: { frame: number; n: number } | null;
}

export function ExplainStage({ explanation, program, entry, code, runKey, jump }: Props) {
  const { plan } = explanation;
  const frames = useFrames(plan.frames.length, { autoplay: false }, { initialStepByStep: true, resetKey: runKey });
  const frame = plan.frames[frames.frame] ?? plan.frames[0];
  const chapterIndex = frame?.chapter ?? 0;
  const chapter = plan.chapters[chapterIndex];
  const events = useMemo(() => explanation.run.trace ?? [], [explanation.run.trace]);

  // the picture facts of each chapter (its part's loop)
  const facts = useMemo<PictureFacts[]>(
    () =>
      plan.chapters.map((c) => {
        const part = explanation.parts.find((p) => p.id === c.partId);
        return part ? pictureFacts(part, c.picture, program, entry) : { picture: c.picture, loopLine: null, variable: null, bound: null, inner: null, arrays: [], shrinks: false, range: null, container: null };
      }),
    [plan.chapters, explanation.parts, program, entry],
  );

  // code-map cards jump here
  const { goTo } = frames;
  const lastJump = useRef<number | null>(null);
  useEffect(() => {
    if (!jump || lastJump.current === jump.n) return;
    lastJump.current = jump.n;
    goTo(jump.frame);
  }, [jump, goTo]);

  // keyboard: ← / → for frames (not while typing)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.altKey || e.ctrlKey || e.metaKey || t?.closest('input, textarea, select, [contenteditable="true"], .cm-editor')) return;
      if (e.key === 'ArrowRight') frames.next();
      else if (e.key === 'ArrowLeft') frames.prev();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [frames]);

  const highlight = useMemo<CodeHighlight>(
    () => ({ line: frame?.line ?? null, setLine: () => {}, variables: frame?.rows ?? null, setVariables: () => {} }),
    [frame],
  );
  const codeBlock = useMemo(() => ({ language: explanation.lang, content: code, source: 'Your code' }), [code, explanation.lang]);
  const goChapter = (k: number) => {
    const c = plan.chapters[k];
    if (c) frames.goTo(c.first);
  };

  return (
    <section className="ex-anim" aria-labelledby="ex-anim-title">
      <h2 id="ex-anim-title" className="ex-h2">
        Watch it run
      </h2>
      {explanation.cutNote && <p className="ex-note">{explanation.cutNote}</p>}
      <nav className="ex-chapters" aria-label="Chapters">
        <button type="button" className="anim-btn" onClick={() => goChapter(chapterIndex - 1)} disabled={chapterIndex <= 0} aria-label="Previous chapter" title="Previous chapter">
          ⏮
        </button>
        <ol className="ex-chapters__list">
          {plan.chapters.map((c, k) => (
            <li key={`${c.title}-${k}`}>
              <button type="button" className={`ex-chapter${k === chapterIndex ? ' is-current' : ''}`} aria-current={k === chapterIndex ? 'step' : undefined} onClick={() => goChapter(k)}>
                {c.title}
              </button>
            </li>
          ))}
        </ol>
        <button
          type="button"
          className="anim-btn"
          onClick={() => goChapter(chapterIndex + 1)}
          disabled={chapterIndex >= plan.chapters.length - 1}
          aria-label="Next chapter"
          title="Next chapter"
        >
          ⏭
        </button>
      </nav>
      <CodeHighlightContext.Provider value={highlight}>
        <LessonStage>
          <section className="diagram-panel" aria-label="Animation">
            <AnimatedDiagram frames={frames} narration={frame?.say ?? ''}>
              {frame && (
                <ExplainPicture
                  facts={facts[chapterIndex] ?? facts[0] ?? { picture: chapter?.picture ?? 'step-list', loopLine: null, variable: null, bound: null, inner: null, arrays: [], shrinks: false, range: null, container: null }}
                  events={events}
                  frame={frame}
                  history={plan.frames.slice(0, frames.frame + 1)}
                  entryCall={explanation.run.entryCall ?? `${entry}(…)`}
                  frames={frames}
                  fn={explanation.parts.find((p) => p.id === chapter?.partId)?.fn ?? explanation.entry}
                />
              )}
            </AnimatedDiagram>
          </section>
          <CodeDock code={codeBlock} />
        </LessonStage>
      </CodeHighlightContext.Provider>
    </section>
  );
}
