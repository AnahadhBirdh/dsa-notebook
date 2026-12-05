// The code-run trace drawn big in the scene (docs/UI_V2_1.md section 5): the frame's Variables rows,
// arrays as a row of large cells with their index labels and the loop variables pointing at a cell,
// the other variables as large value tiles (the one that changed this frame is marked and is the
// bubble's anchor). Values are exactly the Variables panel's (lib/variables.ts).
import type { VariableRow } from '../../lib/variables';

export function TraceBoard({ rows }: { rows: VariableRow[] }) {
  const arrays = rows.filter((r) => r.array);
  const scalars = rows.filter((r) => !r.array);
  const changed = scalars.filter((r) => r.changed).at(-1)?.name;
  return (
    <div className="trace-board">
      {arrays.map((r) => {
        const a = r.array;
        if (!a) return null;
        const is = (list: [number, number][], row: number, col: number) => list.some(([x, y]) => x === row && y === col);
        return (
          <div key={r.name} className="trace-arr">
            <p className="trace-arr__name">
              <code>{r.name}</code> <span className="trace-arr__size">{a.dims.join(' × ')} elements</span>
            </p>
            {a.cells.map((cells, row) => (
              <div key={row} className="trace-arr__row" role="list" aria-label={a.dims.length === 2 ? `${r.name} row ${row}` : r.name}>
                {cells.map((cell, col) => {
                  const ptrs = a.dims.length === 1 ? a.pointers.filter((p) => p.index === col) : [];
                  const write = is(a.write, row, col);
                  const read = is(a.read, row, col);
                  return (
                    <div key={col} role="listitem" className={`trace-cell${write ? ' is-write' : read ? ' is-read' : ''}${cell === '—' ? ' is-unset' : ''}`} {...(write || (read && !changed) ? { 'data-bubble-anchor': '' } : {})}>
                      <span className="trace-cell__ptr" aria-hidden={ptrs.length === 0}>
                        {ptrs.map((p) => p.name).join(' ')}
                        {ptrs.length > 0 && ' ↓'}
                      </span>
                      <span className="trace-cell__value">{cell}</span>
                      <span className="trace-cell__index">{a.dims.length === 2 ? `[${row}][${col}]` : col}</span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        );
      })}
      {scalars.length > 0 && (
        <div className="trace-vars">
          {scalars.map((r) => (
            <div key={r.name} className={`trace-var${r.changed ? ' is-changed' : ''}${r.tested ? ' is-tested' : ''}`} {...(r.name === changed ? { 'data-bubble-anchor': '' } : {})}>
              <code className="trace-var__name">{r.name}</code>
              <span className="trace-var__value">
                {r.old !== null && (
                  <s className="trace-var__old">
                    <span className="sr-only">was </span>
                    {r.old}
                  </s>
                )}
                <span>{r.value ?? '—'}</span>
              </span>
              {r.tested && <span className="trace-var__tag">tested now</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
