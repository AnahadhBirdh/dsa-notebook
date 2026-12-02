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
import { PollDiagram } from './PollDiagram';

interface DiagramRendererProps {
  lesson: Lesson;
  step: Step;
}

export function DiagramRenderer({ lesson, step }: DiagramRendererProps) {
  return (
    // reducedMotion="user": if the reader asked the system to reduce motion, movement is
    // switched off (only quick fades remain).
    <MotionConfig reducedMotion="user">
      {/* key = step id: each step's diagram starts fresh and plays its short entry animation. */}
      <motion.div
        key={step.id}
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
    // Not built yet (Phase 5) / unknown to the app: visible placeholder.
    case 'number-line':
    case 'module-map':
    case 'timeline':
    case 'unsupported':
      return <DiagramPlaceholder diagram={diagram} />;
    default: {
      // If a new type is added to src/types/lesson.ts but not here, TypeScript fails the build.
      const unhandled: never = diagram;
      return unhandled;
    }
  }
}
