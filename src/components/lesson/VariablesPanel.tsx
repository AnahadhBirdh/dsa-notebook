// The Variables panel beside the code (code steps with codeSync): every variable's current value,
// the expression tested in this frame marked, a changed value flashing with its old value struck
// through, "—" for a variable that does not exist yet. Part of the guide layer.

import { useReviewMode } from '../../lib/reviewMode';
import { useSettings } from '../../lib/settings/settingsContext';
import type { VariableRow } from '../../lib/variables';
import { GuideIcon } from '../guide/GuideIcon';

export function VariablesPanel({ rows }: { rows: VariableRow[] }) {
  const { notesOnly } = useSettings();
  const review = useReviewMode();
  if (notesOnly) return null;
  return (
    <div className={`guide vars${review ? ' is-review' : ''}`}>
      <p className="guide__label">
        <GuideIcon />
        Variables
      </p>
      <table className="vars__table">
        <tbody>
          {rows.map((row) => (
            <tr key={row.name} className={`${row.tested ? 'is-tested' : ''}${row.changed ? ' is-changed' : ''}`}>
              <th scope="row">
                <code>{row.name}</code>
              </th>
              <td>
                {row.old !== null && (
                  <s className="vars__old">
                    <span className="sr-only">was </span>
                    {row.old}
                  </s>
                )}
                <span key={`${row.name}-${row.value}`} className={row.changed ? 'vars__value flash' : 'vars__value'}>
                  {row.value ?? '—'}
                </span>
                {row.tested && <span className="vars__tested">tested now</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
