// `stack` (animated): a vertical container open at the top, like the notes' drawing of a pile of
// plates (docs/LESSON_FORMAT.md).
//   topLabel? (label + arrow at the open end), frames[] { items (bottom → top), waiting?,
//   action?: push | pop, actionItem?, caption?, extra? }
//
// Plates are ellipses with a number. Each plate is keyed by its label, so between frames motion
// moves the SAME plate:
//   push  the plate goes from the waiting area up over the rim, then drops onto the top
//   pop   the top plate lifts up out of the opening and fades away
// A frame with `extra: true` is not in the notes: it gets an "Extra" chip. In Notes only mode
// those frames are left out.
//
// Layout math (SVG units): plate k (0 = bottom) sits at y = FLOOR − PLATE_GAP·(k + ½); the
// container is as tall as the most plates any frame holds, plus one free slot. Waiting plates
// stand in a column to the right of the container, on the same floor.

import { AnimatePresence, motion } from 'motion/react';
import { useSettings } from '../../lib/settings/settingsContext';
import type { StackDiagram as StackData, StackFrame } from '../../types/lesson';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { transitionFor, useFrames } from './animation/useFrames';
import { useNarration } from './diagramContext';
import { SvgDiagram } from './SvgDiagram';

const PLATE_RX = 52;
const PLATE_RY = 15;
const PLATE_GAP = 34;
const WALL_PAD = 14;
const BOX_W = PLATE_RX * 2 + WALL_PAD * 2;
const BOX_X = 40;
const WAIT_X = BOX_X + BOX_W + 90; // centre of the waiting column
const TOP_SPACE = 92; // room above the opening for the label and lifted plates

export function StackDiagram({ diagram }: { diagram: StackData }) {
  const { notesOnly } = useSettings();
  // Notes only: leave out frames that are not in the notes (never all of them).
  const notesFrames = diagram.frames.filter((f) => !f.extra);
  const shownFrames = notesOnly && notesFrames.length > 0 ? notesFrames : diagram.frames;
  const frames = useFrames(shownFrames.length, diagram.animation);
  const frame = shownFrames[frames.frame] ?? shownFrames[0];
  const narration = useNarration(diagram);
  const frameText = frame ? narration[diagram.frames.indexOf(frame)] : undefined;

  const capacity = Math.max(...shownFrames.map((f) => f.items.length)) + 1;
  const maxWaiting = Math.max(0, ...shownFrames.map((f) => f.waiting?.length ?? 0));
  const boxH = capacity * PLATE_GAP + 16;
  const floorY = TOP_SPACE + boxH;
  const W = WAIT_X + PLATE_RX + 30;
  const H = floorY + 24;
  const slotY = (k: number) => floorY - 8 - PLATE_GAP * (k + 0.5);
  const centerX = BOX_X + BOX_W / 2;
  const rimY = TOP_SPACE;

  if (!frame) return null;
  const positions = platePositions(frame, centerX, slotY, floorY);
  const slide = transitionFor(frames, { duration: 0.55, ease: 'easeInOut' });

  return (
    <AnimatedDiagram frames={frames} narration={frameText}>
      <div className="stack-wrap">
        {frame.extra && (
          <span className="stack-extra-chip">
            Extra <span className="sr-only">: this frame is not in the class notes</span>
          </span>
        )}
        <SvgDiagram width={W} height={H} label={describe(frame, diagram.topLabel)}>
          {/* Container: open at the top (no lid), like the notes' drawing */}
          <path
            className="stack-box"
            d={`M ${BOX_X} ${rimY} V ${floorY} H ${BOX_X + BOX_W} V ${rimY}`}
          />
          {diagram.topLabel && (
            <g className="stack-top">
              <text className="stack-top__label" x={centerX} y={rimY - 52}>
                {diagram.topLabel}
              </text>
              <path className="stack-top__arrow" d={`M ${centerX} ${rimY - 44} V ${rimY - 12}`} />
              <path className="stack-top__head" d={`M ${centerX - 7} ${rimY - 20} L ${centerX} ${rimY - 10} L ${centerX + 7} ${rimY - 20} Z`} />
            </g>
          )}
          {maxWaiting > 0 && (frame.waiting?.length ?? 0) > 0 && (
            <text className="stack-waiting-label" x={WAIT_X} y={floorY + 20}>
              waiting
            </text>
          )}

          <AnimatePresence>
            {positions.map(({ label, x, y, inStack }) => {
              const pushing = frame.action === 'push' && frame.actionItem === label && inStack;
              return (
                <motion.g
                  key={label}
                  initial={{ opacity: 0, x, y: y - 30 }}
                  // Push: up over the rim first, then straight down onto the top.
                  animate={
                    pushing && !frames.reducedMotion
                      ? { opacity: 1, x: [null, x, x], y: [null, rimY - 40, y] }
                      : { opacity: 1, x, y }
                  }
                  // Pop: whatever leaves the stack lifts out of the opening and fades.
                  exit={{ opacity: 0, y: rimY - 60, transition: transitionFor(frames, { duration: 0.5 }) }}
                  transition={pushing ? transitionFor(frames, { duration: 0.7, times: [0, 0.5, 1] }) : slide}
                >
                  <Plate label={label} />
                </motion.g>
              );
            })}
          </AnimatePresence>
        </SvgDiagram>
      </div>
    </AnimatedDiagram>
  );
}

interface PlacedPlate {
  label: string;
  x: number;
  y: number;
  inStack: boolean;
}

/** Where every plate of this frame stands: in the stack (bottom → top) or waiting to the right. */
function platePositions(frame: StackFrame, centerX: number, slotY: (k: number) => number, floorY: number): PlacedPlate[] {
  const inStack = frame.items.map((label, k) => ({ label, x: centerX, y: slotY(k), inStack: true }));
  const waiting = (frame.waiting ?? []).map((label, k) => ({
    label,
    x: WAIT_X,
    y: floorY - 8 - PLATE_GAP * (k + 0.5),
    inStack: false,
  }));
  return [...inStack, ...waiting];
}

/** A plate seen from the side: an ellipse with its rim, and its number. Drawn around (0, 0). */
function Plate({ label }: { label: string }) {
  return (
    <g>
      <ellipse className="stack-plate__under" cx={0} cy={4} rx={PLATE_RX} ry={PLATE_RY} />
      <ellipse className="stack-plate" cx={0} cy={0} rx={PLATE_RX} ry={PLATE_RY} />
      <ellipse className="stack-plate__rim" cx={0} cy={0} rx={PLATE_RX - 12} ry={PLATE_RY - 5} />
      <text className="stack-plate__label" x={0} y={0}>
        {label}
      </text>
    </g>
  );
}

function describe(frame: StackFrame, topLabel?: string): string {
  const parts = [`Stack, bottom to top: ${frame.items.join(', ') || 'empty'}`];
  if (topLabel) parts.push(`open end labelled ${topLabel}`);
  if (frame.waiting?.length) parts.push(`waiting outside: ${frame.waiting.join(', ')}`);
  if (frame.action && frame.actionItem) parts.push(`${frame.action} ${frame.actionItem}`);
  return parts.join('. ');
}
