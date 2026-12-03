// Guide-layer text with **bold** parts and `code` parts. Bold words name a value that just changed:
// they flash (CSS animation, restarted on every frame by `flashKey`) at the same moment as that
// value in the picture. `code` (generated narration quotes the code: "`i++` → i goes from 1 to 2")
// is shown as code. Guide text only: the mentor's notes never go through here.

import { Fragment } from 'react';
import { MathText } from '../lesson/MathText';

/** Plain text with `code` spans. */
function WithCode({ text }: { text: string }) {
  const parts = text.split(/`([^`]+)`/g); // odd indexes are code
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <code key={i} className="guide-code">
            {part}
          </code>
        ) : (
          <Fragment key={i}>{part && <MathText text={part} />}</Fragment>
        ),
      )}
    </>
  );
}

export function GuideText({ text, flashKey }: { text: string; flashKey?: string | number }) {
  const parts = text.split(/\*\*(.+?)\*\*/g); // odd indexes are the bold parts
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <strong key={`${flashKey ?? ''}-${i}`} className="guide-bold">
            <WithCode text={part} />
          </strong>
        ) : (
          <Fragment key={i}>
            <WithCode text={part} />
          </Fragment>
        ),
      )}
    </>
  );
}
