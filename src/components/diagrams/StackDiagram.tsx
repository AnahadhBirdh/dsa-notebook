// `stack` (animated): a pile of plates, like the notes' drawing (docs/LESSON_FORMAT.md).
//   topLabel? (the open end), frames[] { items (bottom → top), waiting?, action?: push | pop,
//   actionItem?, caption?, extra? }
// UI v2.4 (docs/UI_V2_4_ALL.md section 2): plates (numbered slabs) in a 3D open box, the newest on
// top in ink, waiting plates beside it; tiles Size and Top. A frame with `extra: true` is not in
// the notes: it gets an "Extra" chip. A frame's caption is the bubble's sentence (UI v2.5: never
// printed again inside the picture).
import type { StackDiagram as StackData } from '../../types/lesson';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { useFrames } from './animation/useFrames';
import { useNarration } from './diagramContext';
import { IsoPile } from '../scenes/IsoPile';
import { plateCall } from '../../lib/plateCall';

const topLabel = (item: string | undefined) => (item === undefined ? '—' : plateCall(item) ? `${plateCall(item)?.name ?? ''}()` : item);

export function StackDiagram({ diagram }: { diagram: StackData }) {
  const shownFrames = diagram.frames;
  const frames = useFrames(shownFrames.length, diagram.animation);
  const frame = shownFrames[frames.frame] ?? shownFrames[0];
  const narration = useNarration(diagram);
  const frameText = frame ? narration[diagram.frames.indexOf(frame)] : undefined;

  const capacity = Math.max(...shownFrames.map((f) => f.items.length)) + 1;

  if (!frame) return null;

  // UI v2.4: plates piled in a 3D open box, the newest on top; tiles: size and top
  const tiles = [
    { label: 'SIZE', value: String(frame.items.length) },
    // a call's box: only its function ("main()"); its variables are on the plate (Part 28 item 6)
    { label: 'TOP', value: topLabel(frame.items[frame.items.length - 1]) },
  ];
  return (
    <AnimatedDiagram frames={frames} narration={frameText} tiles={tiles}>
      {frame.extra && (
        <span className="stack-extra-chip" data-fit-skip="">
          Extra <span className="sr-only">: this frame is not in the class notes</span>
        </span>
      )}
      <IsoPile items={frame.items} waiting={frame.waiting ?? []} capacity={capacity} popped={frame.action === 'pop' ? (frame.actionItem ?? null) : null} label={`A stack, bottom to top: ${frame.items.join(', ') || 'empty'}`} />
    </AnimatedDiagram>
  );
}
