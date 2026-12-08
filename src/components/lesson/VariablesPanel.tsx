// The Variables panel beside the code (code steps with codeSync): every variable's current value,
// the expression tested in this frame marked, a changed value flashing with its old value struck
// through, "—" for a variable that does not exist yet. Part of the guide layer.

import { VariableMeaning } from './LessonContext';
import type { TraceArray } from '../../playground/interpreter';
import { useReviewMode } from '../../lib/reviewMode';
import type { VariableRow } from '../../lib/variables';
import { GuideIcon } from '../guide/GuideIcon';

export function VariablesPanel({ rows }: { rows: VariableRow[] }) {
  const review = useReviewMode();
  return (
    <div className={`guide vars${review ? ' is-review' : ''}`}>
      <p className="guide__label">
        <GuideIcon />
        <span>Variables</span>
      </p>
      <table className="vars__table">
        <tbody>
          {rows.map((row) => (
            <tr key={row.name} className={`${row.tested ? 'is-tested' : ''}${row.changed ? ' is-changed' : ''}`}>
              <th scope="row">
                <code>{row.name}</code> <VariableMeaning name={row.name} />
              </th>
              <td>
                {row.array ? (
                  <ArrayCells name={row.name} array={row.array} />
                ) : (
                  <>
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
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** An array as a row of cells with indexes under them (2D: a small grid). The cell read now is
 * outlined blue, the cell written now green; an index variable (i) points at its cell. */
export function ArrayCells({ name, array }: { name: string; array: TraceArray }) {
  const is = (list: [number, number][], r: number, c: number) => list.some(([a, b]) => a === r && b === c);
  const cut = array.dims.length === 1 ? (array.dims[0] ?? 0) > (array.cells[0]?.length ?? 0) : (array.dims[0] ?? 0) > array.cells.length || (array.dims[1] ?? 0) > (array.cells[0]?.length ?? 0);
  const describe = (r: number, c: number) => {
    const where = array.dims.length === 1 ? `${name}[${c}]` : `${name}[${r}][${c}]`;
    const state = is(array.write, r, c) ? ', written now' : is(array.read, r, c) ? ', read now' : '';
    return `${where} = ${array.cells[r]?.[c] ?? '—'}${state}`;
  };
  return (
    <div className={`vars-arr${array.dims.length === 2 ? ' is-grid' : ''}`}>
      <table className="vars-arr__table" aria-label={`${name}: ${array.dims.join(' × ')} elements`}>
        <tbody>
          {array.dims.length === 1 && array.pointers.length > 0 && (
            <tr className="vars-arr__pointers" aria-hidden="true">
              {(array.cells[0] ?? []).map((_, c) => (
                <td key={c}>{array.pointers.filter((p) => p.index === c).map((p) => `${p.name}↓`).join(' ')}</td>
              ))}
            </tr>
          )}
          {array.cells.map((row, r) => (
            <tr key={r}>
              {array.dims.length === 2 && (
                <th scope="row" className="vars-arr__index">
                  {r}
                </th>
              )}
              {row.map((cell, c) => (
                <td
                  key={c}
                  className={`vars-arr__cell${is(array.write, r, c) ? ' is-write flash' : is(array.read, r, c) ? ' is-read' : ''}${cell === '—' ? ' is-unset' : ''}`}
                  aria-label={describe(r, c)}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
          {array.dims.length === 1 && (
            <tr className="vars-arr__indexes" aria-hidden="true">
              {(array.cells[0] ?? []).map((_, c) => (
                <td key={c}>{c}</td>
              ))}
            </tr>
          )}
        </tbody>
      </table>
      {cut && <span className="vars-arr__more">… ({array.dims.join(' × ')} in all)</span>}
      {array.pointers.length > 0 && <span className="sr-only">{array.pointers.map((p) => `${p.name} points at ${name}[${p.index}]`).join('; ')}</span>}
    </div>
  );
}
