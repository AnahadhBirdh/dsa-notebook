// The narration box under every animated / interactive diagram (above the controls): what is
// happening in this frame and why, in plain words. Guide style; the aria-live region; hidden in
// Notes only mode (the picture still animates); outlined in Review mode.

import { useReviewMode } from '../../lib/reviewMode';
import { useSettings } from '../../lib/settings/settingsContext';
import { GuideIcon } from './GuideIcon';
import { GuideText } from './GuideText';

interface NarrationBoxProps {
  /** The frame's narration (may hold several lines, separated by "\n"). */
  text: string;
  /** Frame 1's opening line (animation.intro, or the "Press ▶" hint): its own muted line with ▶. */
  opening?: string;
  /** Changes on every frame, so bold words flash again. */
  flashKey?: string | number;
  /** false: do not announce (text that changes many times a second, e.g. a running race). */
  live?: boolean;
}

export function NarrationBox({ text, opening, flashKey, live = true }: NarrationBoxProps) {
  const { notesOnly } = useSettings();
  const review = useReviewMode();
  if (notesOnly) return null;
  const lines = text.split('\n').filter((l) => l.trim() !== '');

  return (
    <div className={`guide narration${review ? ' is-review' : ''}`} aria-live={live ? 'polite' : 'off'}>
      <p className="guide__label">
        <GuideIcon />
        Guide
      </p>
      {opening && (
        <p className="narration__opening">
          <svg className="narration__play" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
            <path d="M3 2l7 4-7 4z" fill="currentColor" />
          </svg>
          <GuideText text={opening} />
        </p>
      )}
      {lines.map((line, i) => (
        <p key={`${flashKey}-${i}`} className="narration__line">
          <GuideText text={line} flashKey={flashKey} />
        </p>
      ))}
    </div>
  );
}
