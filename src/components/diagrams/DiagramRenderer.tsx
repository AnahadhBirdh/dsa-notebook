// Decides what to draw for a step: looks at `step.diagram.type` and hands the diagram to the
// component for that type. Types without a component yet (and unknown types) get a visible
// placeholder box naming the type. Never crashes, never guesses.
//
// To add a diagram type: update docs/LESSON_FORMAT.md, src/types/lesson.ts,
// src/lib/lessonSchema.ts and the switch below, in the same change (CLAUDE.md).

import { MotionConfig, motion } from 'motion/react';
import type { Lesson, Step } from '../../types/lesson';
import { AgendaDiagram } from './AgendaDiagram';
import { DiagramPlaceholder } from './DiagramPlaceholder';
import { FactorColumnsDiagram } from './FactorColumnsDiagram';
import { ModuleMapDiagram } from './ModuleMapDiagram';
import { NumberLineDiagram } from './NumberLineDiagram';
import { PollDiagram } from './PollDiagram';
import { TimelineDiagram } from './TimelineDiagram';

/**
 * Diagram types that animate FROM the previous step instead of starting fresh, when two
 * steps in a row use them. number-line: items that stay keep their place, moved ones slide.
 */
const CONTINUOUS_TYPES: ReadonlySet<string> = new Set(['number-line']);

interface DiagramRendererProps {
  lesson: Lesson;
  step: Step;
}

export function DiagramRenderer({ lesson, step }: DiagramRendererProps) {
  return (
    // reducedMotion="user": if the reader asked the system to reduce motion, movement is
    // switched off (only quick fades remain).
    <MotionConfig reducedMotion="user">
      {/* The key decides whether React keeps the diagram or starts a new one:
          - most types: key = step id → each step's diagram starts fresh (entry animation);
          - continuous types: key = type → consecutive steps of that type keep the same
            component, so it can animate the change from the previous step. */}
      <motion.div
        key={CONTINUOUS_TYPES.has(step.diagram.type) ? `type:${step.diagram.type}` : step.id}
        className="diagram-frame"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.15 }}
      >
        <DiagramForType lesson={lesson} step={step} />
      </motion.div>
    </MotionConfig>
  );
}

function DiagramForType({ lesson, step }: DiagramRendererProps) {
  const diagram = step.diagram;
  switch (diagram.type) {
    case 'agenda':
      return <AgendaDiagram diagram={diagram} />;
    case 'factor-columns':
      return <FactorColumnsDiagram diagram={diagram} />;
    case 'poll':
      return <PollDiagram lesson={lesson} step={step} />;
    case 'number-line':
      return <NumberLineDiagram diagram={diagram} />;
    case 'module-map':
      return <ModuleMapDiagram diagram={diagram} />;
    case 'timeline':
      // No props of its own: draws the step's notes lines, exactly as written.
      return <TimelineDiagram lines={step.notes} />;
    // A type the app does not know: visible placeholder naming it.
    case 'unsupported':
      return <DiagramPlaceholder diagram={diagram} />;
    default: {
      // If a new type is added to src/types/lesson.ts but not here, TypeScript fails the build.
      const unhandled: never = diagram;
      return unhandled;
    }
  }
}
