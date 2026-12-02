// The narration box under every animated / interactive diagram (above the controls): what is
// happening in this frame and why, in plain words. Guide style; the aria-live region; hidden in
// Notes only mode (the picture still animates); outlined in Review mode.

import { useReviewMode } from '../../lib/reviewMode';
import { useSettings } from '../../lib/settings/settingsContext';
import { GuideIcon } from './GuideIcon';
import { GuideText } from './GuideText';

interface NarrationBoxProps {
  /** Lines of narration; the first of two is the opening line (animation.intro). */
  text: string;
  /** Changes on every frame, so bold words flash again. */
  flashKey?: string | number;
  /** false: do not announce (text that changes many times a second, e.g. a running race). */
  live?: boolean;
}

export function NarrationBox({ text, flashKey, live = true }: NarrationBoxProps) {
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
      {lines.map((line, i) => (
        <p key={`${flashKey}-${i}`} className={`narration__line${lines.length > 1 && i === 0 ? ' is-opening' : ''}`}>
          <GuideText text={line} flashKey={flashKey} />
        </p>
      ))}
    </div>
  );
}
