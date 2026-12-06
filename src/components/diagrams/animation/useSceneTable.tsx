// Scene | Table (docs/UI_V2_4_ALL.md section 1): a diagram with a table view opens on its v2.4
// scene; the older picture or table stays one click away. The switch goes into the stage head's
// slot. The reader's pick holds while the step is open.
import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useSlot } from '../../../lib/useSlot';

export function useSceneTable(enabled = true): { table: boolean; switcher: ReactNode } {
  const [table, setTable] = useState(false);
  const slot = useSlot('stage-switch-slot');
  if (!enabled) return { table: false, switcher: null };
  const node = (
    <div className="view-switch" role="group" aria-label="View">
      <button type="button" className={`view-switch__btn${!table ? ' is-on' : ''}`} aria-pressed={!table} onClick={() => setTable(false)}>
        Scene
      </button>
      <button type="button" className={`view-switch__btn${table ? ' is-on' : ''}`} aria-pressed={table} onClick={() => setTable(true)}>
        Table
      </button>
    </div>
  );
  return { table, switcher: slot ? createPortal(node, slot) : node };
}
