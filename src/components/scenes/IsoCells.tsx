// `space-tally` in 3D (docs/UI_V2_4_ALL.md section 2): memory cells as cubes, one cube = 4 bytes,
// one row per declaration; red = input / output, blue = auxiliary (the notes' colours). A long row
// shows its first cubes and "+ k more". viewBox 900 × H.
import { box, iso } from '../../scenes/iso/iso';

export interface CellRow {
  label: string;
  cells: number;
  kind: 'input' | 'output' | 'aux';
  bytes: string;
  current?: boolean;
}

const W = 900;
const MAX = 16;

export function IsoCells({ rows, label }: { rows: CellRow[]; label: string }) {
  const H = Math.max(300, 90 + rows.length * 70);
  const g = iso(300, 40, 1.9);
  return (
    <svg className="iso-svg iso-cells" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {rows.map((r, k) => {
        const n = Math.min(r.cells, MAX);
        const y0 = k * 2.3;
        const start = box(g, 0, y0, { h: 0 });
        return (
          <g key={k} className={`cell-row is-${r.kind === 'aux' ? 'blue' : 'red'}${r.current ? ' is-current' : ''}`} data-anchor={r.current ? 'current' : undefined}>
            <text className="cell-row__decl" x={start.topCenter[0] - 40} y={start.topCenter[1] + 10} textAnchor="end">
              {r.label}
            </text>
            {Array.from({ length: n }, (_, c) => {
              const geo = box(g, c * 1.05, y0, { di: 0.95, dj: 1.4, inset: 0.92 });
              return (
                <g key={c} className="cell-cube">
                  <polygon className="cell-cube__l" points={geo.left} />
                  <polygon className="cell-cube__r" points={geo.right} />
                  <polygon className="cell-cube__t" points={geo.top} />
                </g>
              );
            })}
            {(() => {
              const end = box(g, n * 1.05 + 0.4, y0, { h: 0 });
              return (
                <text className="cell-row__bytes" x={end.topCenter[0] + 6} y={end.topCenter[1] + 10}>
                  {r.cells > MAX ? `+ ${r.cells - MAX} more · ` : ''}
                  {r.bytes}
                </text>
              );
            })()}
          </g>
        );
      })}
    </svg>
  );
}
