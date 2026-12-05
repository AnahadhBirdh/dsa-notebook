// `range-meter` in the 3D kit (docs/UI_V2.md section 6): the array as a row of paper cubes; int and
// long long as two trays of different sizes (a dashed rim shows how many digits each holds: int 10,
// long long 19); the sum as a stack of cubes, one per digit, standing in its type's tray: it fits, or
// the cubes above the rim (or the top one, when it has the same number of digits but is too big)
// spill red. The odometer is a row of digit cubes that roll; red once int has wrapped around.
import { useId, useMemo } from 'react';
import { formatSceneNumber } from '../../lib/formatSceneNumber';
import { box, iso, lifted, pt, slab, stack } from '../../scenes/iso/iso';
import { Cube, IsoDefs, Slab } from './iso/IsoKit';
import type { SceneDrawProps } from './SceneView';

const big = (v: unknown): bigint | null => (typeof v === 'bigint' ? v : typeof v === 'number' ? BigInt(v) : null);
const digits = (x: bigint) => (x < 0n ? -x : x).toString().length;
const CAP = { int: 10, long: 19 } as const;

export function RangeMeterScene({ state }: SceneDrawProps) {
  const id = useId().replace(/:/g, '');
  const len = Number(big(state.arrayLen) ?? 0n);
  const fill = big(state.fill);
  const sum = big(state.sum);
  const type = state.type as 'int' | 'long' | null;
  const fits = state.fits as string | null;
  const odo = big(state.odometer) ?? 0n;
  const odoText = (odo < 0n ? '-' : '+') + (odo < 0n ? -odo : odo).toString().padStart(10, '0');

  // text on the left; the array top right, the two trays bottom right (int 10 digits tall, long long
  // 19), the odometer bottom left
  const geo = useMemo(() => {
    const ga = iso(300, 26, 0.75);
    const array = { slab: slab(ga, 0, 0, 12, 1, 8), cubes: Array.from({ length: 12 }, (_, k) => box(ga, k, 0)) };
    const tray = (ox: number, cap: number) => {
      const g = iso(ox, 330, 0.7);
      const s = slab(g, 0, 0, 2, 2, 10);
      const up = cap * g.ch;
      const c = s.corners;
      // the capacity: the rim lifted to `cap` cubes, joined to the tray by dashed edges
      const edges = [c.left, c.front, c.right].map(([x, y]) => ({ x, y1: y, y2: y - up }));
      return { g, slab: s, rim: lifted(s, up), edges, column: stack(g, 0.5, 0.5, 19), label: pt(g, 1, 2) };
    };
    const go = iso(40, 268, 0.7);
    return { array, int: tray(290, CAP.int), long: tray(450, CAP.long), odo: Array.from({ length: 11 }, (_, k) => box(go, k, 0)) };
  }, []);

  const column = (t: 'int' | 'long') => {
    if (type !== t || sum === null) return null;
    const tray = geo[t];
    const n = Math.max(1, digits(sum));
    const cap = CAP[t];
    return tray.column.slice(0, n).map((q, k) => {
      const spill = k >= cap || (fits !== 'fits' && k === n - 1);
      return <Cube key={`${String(sum)}-${k}`} geo={q} id={id} tone={spill ? 'bad' : 'paper'} dropDelay={k * 40} />;
    });
  };

  return (
    <svg data-zone="main" className="iso-svg range3" viewBox="0 0 520 440" role="img" aria-label={`Array of ${len} elements${fill !== null ? `, each ${fill}` : ''}; sum ${sum !== null ? formatSceneNumber(sum) : 'not yet'}${type ? ` in ${type}: ${fits ?? ''}` : ''}; int odometer ${formatSceneNumber(odo)}`}>
      <IsoDefs id={id} />
      <g data-anchor="array">
        <Slab geo={geo.array.slab} id={id} />
        {geo.array.cubes.slice(0, Math.min(len, 12)).map((q, k) => (
          <Cube key={k} geo={q} id={id} dropDelay={k * 30} />
        ))}
        <text data-zone="labels" className="iso-label" x={12} y={22}>
          ARRAY
        </text>
        <text data-zone="labels" className="iso-text" x={12} y={42}>
          {len ? `${formatSceneNumber(len)} element${len === 1 ? '' : 's'}${fill !== null ? `, each ${formatSceneNumber(fill)}` : ''}` : '(not built yet)'}
          {len > 12 ? ` · 12 drawn` : ''}
        </text>
      </g>
      <g data-anchor="sum">
        <text data-zone="labels" className="iso-label" x={12} y={120}>
          SUM
        </text>
        <text data-zone="labels" className="iso-big" x={12} y={146} fontSize={22}>
          {sum !== null ? formatSceneNumber(sum) : '—'}
        </text>
        {sum !== null && (
          <text data-zone="labels" className="iso-text is-dim" x={12} y={168}>
            {digits(sum)} digit{digits(sum) === 1 ? '' : 's'} = {digits(sum)} cube{digits(sum) === 1 ? '' : 's'}
          </text>
        )}
      </g>
      {(['int', 'long'] as const).map((t) => {
        const tray = geo[t];
        const bad = type === t && fits !== null && fits !== 'fits';
        return (
          <g key={t} data-anchor={t} className={`range3__tray${type === t ? ' is-used' : ''}`}>
            <Slab geo={tray.slab} id={id} bad={bad} />
            <polygon className={`range3__rim${bad ? ' is-bad' : ''}`} points={tray.rim} />
            {tray.edges.map((e, k) => (
              <line key={k} className={`range3__rim${bad ? ' is-bad' : ''}`} x1={e.x} y1={e.y1} x2={e.x} y2={e.y2} />
            ))}
            {column(t)}
            <text data-zone="labels" className="iso-text" x={tray.label[0]} y={tray.label[1] + 30} textAnchor="middle">
              {t === 'int' ? 'int' : 'long long'}
            </text>
            <text data-zone="labels" className="iso-label" x={tray.label[0]} y={tray.label[1] + 46} textAnchor="middle">
              {t === 'int' ? 'up to 2.1 × 10⁹' : 'up to 9.2 × 10¹⁸'}
            </text>
            {type === t && fits && (
              <text className={`iso-value${bad ? ' is-bad' : ''}`} x={tray.label[0]} y={tray.label[1] + 64} textAnchor="middle">
                {fits}
              </text>
            )}
          </g>
        );
      })}
      <g data-anchor="odometer" className={odo < 0n ? 'is-wrapped' : ''}>
        <text data-zone="labels" className="iso-label" x={12} y={228}>
          INT S (ODOMETER)
        </text>
        <text className={`iso-value${odo < 0n ? ' is-bad' : ''}`} x={12} y={248}>
          {formatSceneNumber(odo)}
        </text>
        {geo.odo.map((q, k) => (
          <g key={`${k}-${odoText[k]}`} className="iso-stamp">
            <Cube geo={q} id={id} tone={odo < 0n ? 'bad' : 'paper'} />
            <text data-zone="main" className="range3__digit" x={q.topCenter[0]} y={q.topCenter[1] + 4} textAnchor="middle">
              {odoText[k]}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
}
