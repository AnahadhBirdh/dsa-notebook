// The Playground's scene card (docs/PAGES_V2_5.md section 1): the same scene card as the lessons,
// with the scene picked from the code's shape. The student's code becomes a "code-run" step that
// the lesson machinery draws (it runs the code itself, in the Web Worker):
//   two nested loops        → nested rows (the inner loop's runs, cube by cube)
//   function calls (depth)  → the call stack boxes, with the trace
//   an array / vector read at a variable index → array-pointers (cells or bars, the pointers)
//   anything else           → the trace: every array as cells, every variable as a box (a scene
//                             is never empty)
// The KEY says which ("picked by the code's shape: nested loops"). Big N (more than 64): no
// animation, only the counts. Never from the notes: this is the student's own code.
import { useMemo } from 'react';
import { SceneKeyExtraContext, V25PageContext } from '../../lib/v25';
import { withCommas } from '../../playground/format';
import type { RunInfo } from '../../playground/protocol';
import type { LangId } from '../../lang';
import type { Lesson, Step } from '../../types/lesson';
import { MAX_SCENE_N, sceneArgs, shapeOf, SHAPE_TEXT } from '../../playground/sceneShape';
import { DiagramPanel } from '../lesson/DiagramPanel';

interface Props {
  code: string;
  lang: LangId;
  entry: string | null;
  args: Record<string, string>;
  stdin: string;
  run: RunInfo | null;
  /** Changes on every Run (a new scene). */
  runId: number;
}

export function PlaygroundScene({ code, lang, entry, args, stdin, run, runId }: Props) {
  const drawn = useMemo(() => sceneArgs(args), [args]);
  const big = Object.entries(args).some(([k, v]) => /^n$/i.test(k) && Number(v) > MAX_SCENE_N) || Object.values(drawn ?? {}).some((v) => Array.isArray(v) && v.length > MAX_SCENE_N);
  const shape = useMemo(() => (run ? shapeOf(run, code, lang) : null), [run, code, lang]);
  const lesson = useMemo<{ lesson: Lesson; step: Step } | null>(() => {
    if (!run || !shape || !drawn || big || run.error) return null;
    const step = {
      id: `run-${runId}`,
      title: 'Your code',
      tag: 'PLAYGROUND',
      notes: [],
      source: { page: 0 },
      code: { language: lang === 'c' ? 'c' : 'cpp', content: code },
      diagram: {
        type: 'code-run',
        view: shape === 'nested' ? 'iterations' : 'trace',
        args: drawn,
        ...(entry && entry !== 'main' ? { entry } : entry === 'main' ? { entry: 'main' } : {}),
        ...(stdin ? { stdin } : {}),
        ...(shape === 'calls' ? { callStack: 'boxes' } : {}),
      },
    } as unknown as Step;
    const l = { id: 'playground', classNumber: 0, title: 'Playground', sections: [{ id: 'pg', title: 'Your code', steps: [step] }] } as unknown as Lesson;
    return { lesson: l, step };
  }, [run, shape, drawn, big, runId, lang, code, entry, stdin]);

  if (!run)
    return (
      <div className="pg2-scene-empty">
        <p>
          Press <strong>▶ Run</strong>: your code runs here as a scene, picked by its shape (nested loops → rows of cubes, calls → the call
          stack, anything else → step by step).
        </p>
      </div>
    );
  if (run.error)
    return (
      <div className="pg2-scene-empty">
        <p>The run stopped with an error (see Errors under the code), so there is nothing to draw.</p>
      </div>
    );
  if (big || !drawn || !lesson) {
    const total = run.loops.reduce((a, l) => a + l.total, 0);
    return (
      <div className="pg2-scene-empty">
        <p>
          {big ? `The input is bigger than ${MAX_SCENE_N}: too many steps to animate.` : "These inputs can't be drawn as a scene."} The run counted{' '}
          <strong>{withCommas(total)}</strong> loop-body runs and <strong>{withCommas(run.calls)}</strong> calls.
        </p>
        <p className="pg2-muted">Pick N = 4 or 10 to watch it run.</p>
      </div>
    );
  }
  return (
    <V25PageContext.Provider value={true}>
      <SceneKeyExtraContext.Provider value={shape ? SHAPE_TEXT[shape] : null}>
        <DiagramPanel key={runId} lesson={lesson.lesson} step={lesson.step} />
      </SceneKeyExtraContext.Provider>
    </V25PageContext.Provider>
  );
}
