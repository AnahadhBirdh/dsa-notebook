// `io-box` (docs/LESSON_FORMAT.md, static): Input → [algorithm] → Output, like the notes'
// picture: the box's first line in purple, its lines in green.

import type { IoBoxDiagram as IoBoxData } from '../../types/lesson';
import { MathText } from '../lesson/MathText';

export function IoBoxDiagram({ diagram }: { diagram: IoBoxData }) {
  return (
    <figure className="iobox" aria-label={`${diagram.left} → ${[diagram.title, ...diagram.middle].filter(Boolean).join(', ')} → ${diagram.right}`}>
      <span className="iobox__end">
        <MathText text={diagram.left} />
      </span>
      <span className="iobox__arrow" aria-hidden="true">
        →
      </span>
      <span className="iobox__box">
        {diagram.title && (
          <span className="iobox__title">
            <MathText text={diagram.title} />
          </span>
        )}
        {diagram.middle.map((line, k) => (
          <span key={k} className="iobox__line">
            <MathText text={line} />
          </span>
        ))}
      </span>
      <span className="iobox__arrow" aria-hidden="true">
        →
      </span>
      <span className="iobox__end">
        <MathText text={diagram.right} />
      </span>
    </figure>
  );
}
