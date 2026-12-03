// Decides what to draw for a step: looks at `step.diagram.type` and hands the diagram to the
// component for that type. Types without a component yet (and unknown types) get a visible
// placeholder box naming the type. Never crashes, never guesses.
//
// To add a diagram type: update docs/LESSON_FORMAT.md, src/types/lesson.ts,
// src/lib/lessonSchema.ts and the switch below, in the same change (CLAUDE.md).

import { MotionConfig, motion } from 'motion/react';
import { useMemo } from 'react';
import { DiagramContext } from './diagramContext';
import type { Lesson, Step } from '../../types/lesson';
import { AgendaDiagram } from './AgendaDiagram';
import { AlgoRaceDiagram } from './AlgoRaceDiagram';
import { CardSortDiagram } from './CardSortDiagram';
import { DerivationDiagram } from './DerivationDiagram';
import { EnvCompareDiagram } from './EnvCompareDiagram';
import { DiagramPlaceholder } from './DiagramPlaceholder';
import { FactorColumnsDiagram } from './FactorColumnsDiagram';
import { FactorPairsDiagram } from './FactorPairsDiagram';
import { FactorScanDiagram } from './FactorScanDiagram';
import { GraphFireDiagram } from './GraphFireDiagram';
import { GroupingDiagram } from './GroupingDiagram';
import { LoopRunDiagram } from './LoopRunDiagram';
import { CodeRunDiagram } from './CodeRunDiagram';
import { GrowthChartDiagram } from './GrowthChartDiagram';
import { OrderLadderDiagram } from './OrderLadderDiagram';
import { TermShareDiagram } from './TermShareDiagram';
import { IoBoxDiagram } from './IoBoxDiagram';
import { SpaceTallyDiagram } from './SpaceTallyDiagram';
import { TleCheckDiagram } from './TleCheckDiagram';
import { ModuleMapDiagram } from './ModuleMapDiagram';
import { NumberLineDiagram } from './NumberLineDiagram';
import { PairSumDiagram } from './PairSumDiagram';
import { PollDiagram } from './PollDiagram';
import { PowerLadderDiagram } from './PowerLadderDiagram';
import { StackDiagram } from './StackDiagram';
import { SyllabusDiagram } from './SyllabusDiagram';
import { TimeCompareDiagram } from './TimeCompareDiagram';
import { TimelineDiagram } from './TimelineDiagram';
import { TraceTableDiagram } from './TraceTableDiagram';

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
  const context = useMemo(() => ({ lesson, step }), [lesson, step]);
  // reducedMotion="user": if the reader asked the system to reduce motion, movement is
  // switched off (only quick fades remain).
  return (
    <DiagramContext.Provider value={context}>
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
    </DiagramContext.Provider>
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
    // Animated types (each uses the shared engine: useFrames + AnimationControls).
    case 'card-sort':
      return <CardSortDiagram diagram={diagram} />;
    case 'derivation':
      return <DerivationDiagram diagram={diagram} />;
    case 'trace-table':
      return <TraceTableDiagram diagram={diagram} />;
    case 'grouping':
      return <GroupingDiagram diagram={diagram} />;
    case 'stack':
      return <StackDiagram diagram={diagram} />;
    case 'time-compare':
      return <TimeCompareDiagram diagram={diagram} />;
    // Computed types: values calculated by src/lib/factors.ts.
    case 'factor-scan':
      return <FactorScanDiagram diagram={diagram} />;
    case 'factor-pairs':
      return <FactorPairsDiagram diagram={diagram} />;
    case 'algo-race':
      return <AlgoRaceDiagram diagram={diagram} />;
    case 'graph-fire':
      return <GraphFireDiagram diagram={diagram} />;
    // Reads its table from the lesson's datasets (written once, shared by many steps).
    case 'syllabus':
      return <SyllabusDiagram diagram={diagram} datasets={lesson.datasets} />;
    case 'env-compare':
      return <EnvCompareDiagram diagram={diagram} />;
    case 'power-ladder':
      return <PowerLadderDiagram diagram={diagram} />;
    case 'pair-sum':
      return <PairSumDiagram diagram={diagram} />;
    case 'loop-run':
      return <LoopRunDiagram diagram={diagram} />;
    case 'code-run':
      return <CodeRunDiagram diagram={diagram} />;
    // Computed from formulas in N (src/lib/growth.ts).
    case 'growth-chart':
      return <GrowthChartDiagram diagram={diagram} />;
    case 'order-ladder':
      return <OrderLadderDiagram diagram={diagram} />;
    case 'term-share':
      return <TermShareDiagram diagram={diagram} />;
    // Class 6: memory, Will it TLE?, Input → algorithm → Output
    case 'space-tally':
      return <SpaceTallyDiagram diagram={diagram} />;
    case 'tle-check':
      return <TleCheckDiagram diagram={diagram} />;
    case 'io-box':
      return <IoBoxDiagram diagram={diagram} />;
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
