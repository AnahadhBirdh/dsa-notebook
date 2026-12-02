// Guide-layer text with **bold** parts. Bold words name a value that just changed: they flash
// (CSS animation, restarted on every frame by `flashKey`) at the same moment as that value in
// the picture.

import { Fragment } from 'react';
import { MathText } from '../lesson/MathText';

export function GuideText({ text, flashKey }: { text: string; flashKey?: string | number }) {
  const parts = text.split(/\*\*(.+?)\*\*/g); // odd indexes are the bold parts
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <strong key={`${flashKey ?? ''}-${i}`} className="guide-bold">
            <MathText text={part} />
          </strong>
        ) : (
          <Fragment key={i}>
            <MathText text={part} />
          </Fragment>
        ),
      )}
    </>
  );
}
