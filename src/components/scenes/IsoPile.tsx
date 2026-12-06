// The `stack` diagram in 3D (docs/UI_V2_4_ALL.md section 2): plates (thin ruled slabs, a number
// on each) piled in an open box, the newest on top in ink; plates still waiting stand beside it.
// Keyed by label, so a plate keeps its element from frame to frame. viewBox 900 × 400.
import { useId } from 'react';
import { box, iso, pts, slab } from '../../scenes/iso/iso';
import { Cube, IsoDefs, Slab } from './iso/IsoKit';
import { plateCall } from '../../lib/plateCall';

const W = 900;
const H = 400;

/** A plate's label (Part 28 item 6): a call's box shows its function in bold and its variables on
 * a smaller line under it, sized to fit the plate (down to 12px, then a second line). */
function PlateLabel({ item, x, y, width }: { item: string; x: number; y: number; width: number }) {
  const call = plateCall(item);
  if (!call) {
    return (
      <text className="pile-plate__t" x={x} y={y + 6} textAnchor="middle">
        {item}
      </text>
    );
  }
  // mono text: a character is about 0.6 of the font size wide
  const fit = (text: string) => width / Math.max(1, text.length * 0.6);
  let lines = [call.vars];
  let size = Math.min(14, fit(call.vars));
  if (size < 12) {
    const words = call.vars.split(/\s+/);
    const half = Math.ceil(words.length / 2);
    lines = [words.slice(0, half).join(' '), words.slice(half).join(' ')];
    size = Math.max(9, Math.min(14, ...lines.map(fit)));
  }
  const top = y - (lines.length === 1 ? 4 : 10);
  return (
    <>
      <text className="pile-plate__t is-name" x={x} y={top} textAnchor="middle">
        {call.name}
      </text>
      {lines.map((l, k) => (
        <text key={k} className="pile-plate__t is-vars" x={x} y={top + 6 + (k + 1) * (size + 3)} textAnchor="middle" style={{ fontSize: size }}>
          {l}
        </text>
      ))}
    </>
  );
}

export function IsoPile({ items, waiting = [], capacity, label, popped }: { items: string[]; waiting?: string[]; capacity: number; label: string; popped?: string | null }) {
  const id = useId().replace(/:/g, '');
  const g = iso(330, 170, 2.6);
  const plateH = g.ch * 0.55;
  const floor = slab(g, -0.6, -0.6, 4.2, 4.2, 14);
  const c = slab(g, -0.6, -0.6, 4.2, 4.2, 0).corners;
  const rimZ = (capacity + 0.6) * (plateH + 4);
  const up = (p: readonly [number, number], z: number) => [p[0], p[1] - z] as const;
  return (
    <svg className="iso-svg iso-pile" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <IsoDefs id={id} />
      <Slab geo={floor} id={id} />
      {/* the box: back walls first, the plates, then the front edges */}
      <polygon className="pile-wall" points={pts([c.left, c.back, up(c.back, rimZ), up(c.left, rimZ)])} />
      <polygon className="pile-wall" points={pts([c.back, c.right, up(c.right, rimZ), up(c.back, rimZ)])} />
      {items.map((it, k) => {
        const geo = box(g, 0, 0, { di: 3, dj: 3, z0: k * (plateH + 4), h: plateH, inset: 0.96 });
        const top = k === items.length - 1;
        return (
          <g key={it} className={`pile-plate${top ? ' is-top' : ''}`} data-anchor={top ? 'top' : `plate:${k}`}>
            <Cube geo={geo} id={id} tone={top ? 'ink' : 'paper'} />
            <PlateLabel item={it} x={geo.topCenter[0]} y={geo.topCenter[1]} width={3 * g.hw * 1.05} />
          </g>
        );
      })}
      <polyline className="pile-rim" points={pts([up(c.left, rimZ), up(c.front, rimZ), up(c.right, rimZ)])} />
      <polyline className="pile-rim" points={pts([c.left, c.front, c.right])} />
      <line className="pile-rim" x1={c.front[0]} y1={c.front[1]} x2={c.front[0]} y2={c.front[1] - rimZ} />
      <text className="pile-label" x={c.front[0]} y={c.front[1] + 34} textAnchor="middle">
        top of the stack is the open end
      </text>
      {waiting.map((it, k) => {
        const geo = box(g, 5.2, 0, { di: 2.4, dj: 2.4, z0: k * (plateH + 4), h: plateH, inset: 0.96 });
        return (
          <g key={`w-${it}`} className="pile-plate is-waiting">
            <Cube geo={geo} id={id} tone="paper" opacity={0.6} />
            <PlateLabel item={it} x={geo.topCenter[0]} y={geo.topCenter[1]} width={2.4 * g.hw * 1.05} />
          </g>
        );
      })}
      {waiting.length > 0 && (
        <text className="pile-label" x={box(g, 5.2, 0, { di: 2.4, dj: 2.4 }).topCenter[0]} y={box(g, 5.2, 0, { di: 2.4, dj: 2.4 }).topCenter[1] + 56} textAnchor="middle">
          waiting
        </text>
      )}
      {popped && (
        <text className="pile-popped" x={W - 40} y={60} textAnchor="end">
          {popped} taken off the top
        </text>
      )}
    </svg>
  );
}
