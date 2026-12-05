// The Learn / Revise switch in the header (docs/LEARN_MODE.md "Modes").
import { setMode, useLearnMode } from '../../lib/learnMode';

export function ModeSwitch() {
  const mode = useLearnMode();
  return (
    <div className="mode-switch" role="group" aria-label="Mode">
      {(['learn', 'revise'] as const).map((m) => (
        <button key={m} type="button" className={`mode-switch__btn${mode === m ? ' is-on' : ''}`} aria-pressed={mode === m} onClick={() => setMode(m)} title={m === 'learn' ? 'Learn: scenes, checkpoints and theory first' : 'Revise: the notes view first, answers shown'}>
          {m === 'learn' ? 'Learn' : 'Revise'}
        </button>
      ))}
    </div>
  );
}
