import { useSettings } from '../../lib/settings/settingsContext';

/** "Notes only" on/off. When on, every Extra box is hidden. */
export function NotesOnlyToggle() {
  const { notesOnly, setNotesOnly } = useSettings();

  return (
    <button
      type="button"
      className="tool-toggle"
      aria-pressed={notesOnly}
      onClick={() => setNotesOnly(!notesOnly)}
      title="Hide everything that is not from the class notes"
    >
      <span className="switch" aria-hidden="true" />
      <span>Notes only</span>
      <span className="tool-toggle__state" aria-hidden="true">
        {notesOnly ? 'On' : 'Off'}
      </span>
    </button>
  );
}
