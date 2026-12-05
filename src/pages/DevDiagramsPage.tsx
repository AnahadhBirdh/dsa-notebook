// #/dev/diagrams — DEV ONLY (not included in the production build; see App.tsx).
// A gallery of every diagram type, to test diagrams without clicking through lessons.
//
// The samples are not invented: they are the real steps of every lesson file, both the
// published ones (src/lessons) and the ones waiting in later/, grouped by diagram type.
// Each sample is drawn with its own lesson and step, exactly as the lesson page would.

import { useMemo, useState } from 'react';
import { DiagramRenderer } from '../components/diagrams/DiagramRenderer';
import { CodeBlock } from '../components/lesson/CodeBlock';
import { CodeHighlightContext, type CodeHighlight, type CodeLine } from '../lib/codeHighlight';
import type { VariableRow } from '../lib/variables';
import { VariablesPanel } from '../components/lesson/VariablesPanel';
import { KNOWN_DIAGRAM_TYPES, validateLessonData } from '../lib/lessonSchema';
import type { Lesson, Step } from '../types/lesson';
import { learnFiles } from '../lib/learn';
import { SceneView } from '../components/scenes/SceneView';

const files = {
  ...import.meta.glob<unknown>('../lessons/*.json', { eager: true, import: 'default' }),
  ...import.meta.glob<unknown>('../../later/*.json', { eager: true, import: 'default' }),
};

interface Sample {
  lesson: Lesson;
  step: Step;
  folder: string;
}

/** A step whose type the app does not know, to check the placeholder. */
const UNKNOWN_SAMPLE_TYPE = 'unknown-demo';

function loadSamples() {
  const samples: Sample[] = [];
  const invalid: { path: string; errors: string[] }[] = [];
  for (const [path, data] of Object.entries(files)) {
    const fileId = (path.split('/').pop() ?? '').replace(/\.json$/, '');
    const result = validateLessonData(fileId, data);
    if (!result.ok) {
      invalid.push({ path, errors: result.errors });
      continue;
    }
    const folder = path.includes('/later/') ? 'later/' : 'src/lessons/';
    for (const section of result.lesson.sections) {
      for (const step of section.steps) samples.push({ lesson: result.lesson, step, folder });
    }
  }
  // One made-up step for the "unknown type" placeholder (not lesson content).
  const host = samples[0];
  if (host) {
    samples.push({
      ...host,
      step: {
        ...host.step,
        id: 'dev-unknown',
        title: 'Unknown diagram type (placeholder test)',
        diagram: { type: 'unsupported', originalType: UNKNOWN_SAMPLE_TYPE },
      },
    });
  }
  return { samples, invalid };
}

const typeOf = (step: Step) => step.diagram.type;

/** Class 6.5 code-run features: a whole program (main, stdin), call-stack boxes, an expected error + runAs. */
const WHOLE = 'whole programs';
const SCENES = 'scenes';
/** Every Learn-mode scene (src/learn). */
const sceneSamples = learnFiles().flatMap((f) => Object.entries(f.steps).flatMap(([stepId, s]) => (s.scene ? [{ key: `${f.lesson}/${stepId}`, kind: s.scene.kind, scene: s.scene }] : [])));
const isWhole = (step: Step) => step.diagram.type === 'code-run' && (step.diagram.entry === 'main' || step.diagram.stdin !== undefined || step.diagram.callStack !== undefined || step.diagram.expectError !== undefined);

export default function DevDiagramsPage() {
  const { samples, invalid } = useMemo(() => loadSamples(), []);
  const [filter, setFilter] = useState<string>('all');
  const types: string[] = [...KNOWN_DIAGRAM_TYPES, 'unsupported'];
  const shown = filter === 'all' ? samples : filter === WHOLE ? samples.filter((s) => isWhole(s.step)) : samples.filter((s) => typeOf(s.step) === filter);

  return (
    <div className="page dev-page">
      <h1>Diagram gallery (dev only)</h1>
      <p>
        Every step of every lesson file (<code>src/lessons/</code> and <code>later/</code>), grouped by
        diagram type. Only available with <code>npm run dev</code>.
      </p>

      {invalid.map((file) => (
        <div key={file.path} className="lesson-card lesson-card--invalid">
          <strong>{file.path}</strong> <span className="invalid-label">invalid lesson file</span>
          <ul className="invalid-errors">
            {file.errors.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </div>
      ))}

      <div className="dev-filter" role="group" aria-label="Show diagram type">
        <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
          All ({samples.length})
        </button>
        <button type="button" aria-pressed={filter === SCENES} onClick={() => setFilter(SCENES)}>
          {SCENES} (Learn mode, {sceneSamples.length})
        </button>
        <button type="button" aria-pressed={filter === WHOLE} onClick={() => setFilter(WHOLE)}>
          {WHOLE}: main + stdin, call-stack boxes, error + runAs ({samples.filter((s) => isWhole(s.step)).length})
        </button>
        {types.map((type) => {
          const count = samples.filter((s) => typeOf(s.step) === type).length;
          return (
            <button key={type} type="button" aria-pressed={filter === type} onClick={() => setFilter(type)}>
              {type} ({count})
            </button>
          );
        })}
      </div>

      {filter === SCENES && (
        <div className="dev-grid">
          {sceneSamples.map((x) => (
            <section key={x.key} className="lesson-card dev-sample">
              <p className="scene-label">
                {x.key} · {x.kind}
              </p>
              <SceneView scene={x.scene} storeKey={`dev/${x.key}`} />
            </section>
          ))}
        </div>
      )}
      <div className="dev-grid">
        {filter !== SCENES && shown.map((sample) => (
          <SampleCard key={`${sample.lesson.id}/${sample.step.id}`} sample={sample} />
        ))}
      </div>
    </div>
  );
}

function SampleCard({ sample }: { sample: Sample }) {
  const { lesson, step, folder } = sample;
  // Each sample gets its own code highlight, like a lesson page does.
  const [line, setLine] = useState<CodeLine>(null);
  const [variables, setVariables] = useState<VariableRow[] | null>(null);
  const codeHighlight = useMemo<CodeHighlight>(() => ({ line, setLine, variables, setVariables }), [line, variables]);
  const type = step.diagram.type === 'unsupported' ? step.diagram.originalType : step.diagram.type;

  return (
    <CodeHighlightContext.Provider value={codeHighlight}>
      <article className="dev-sample">
        <header className="dev-sample__head">
          <code>{type}</code>
          <span>
            {folder}
            {lesson.id} · {step.id} · “{step.title}”
          </span>
        </header>
        <div className="diagram-panel dev-sample__panel">
          <DiagramRenderer lesson={lesson} step={step} />
        </div>
        {step.code && (
          <div className="code-with-vars">
            <CodeBlock code={step.code} highlightLine={line} />
            {variables && <VariablesPanel rows={variables} />}
          </div>
        )}
      </article>
    </CodeHighlightContext.Provider>
  );
}
