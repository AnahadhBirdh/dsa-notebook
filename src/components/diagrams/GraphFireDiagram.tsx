// `graph-fire` (animated, computed): the "Fire at Petrol Bunk" map (docs/LESSON_FORMAT.md).
// Bunks joined by petrol pipes; fire burns along a pipe at 1 km/min. Every time is computed by
// src/lib/graph.ts (Dijkstra), never typed in.
//
// Modes
//   fire       a clock runs from t = 0; fire moves along the double-line pipes; a bunk blasts when the
//              first fire arrives. Before that it shows its expected time; a faster fire that starts
//              later strikes the old time through and writes the new one next to it (t = 40 → 35).
//              Frames = blast events; between frames the clock and the flames move smoothly.
//   steps      the notes' "# Steps": each frame blasts the unblasted bunk with the least time and
//              updates its neighbours; every bunk keeps its history (b5: 45 37 30, old ones struck).
//   distances  the final picture: labelPrefix + distance on each node, shortest-path tree drawn
//              thick, sourceLabel on the source; frames reveal one node at a time in blast order.
//
// How the fire is drawn at time t (see pipeFire in src/lib/graph.ts): each pipe (u, v) of length w
// is entered by fire from u at d(u) and from v at d(v), each moving at 1 km/min; the two stop where
// they meet. So at time t the burnt part from u is min(t − d(u), meeting point) km long, and a
// flame sits at its tip while it is still moving. The clock: in fire mode frame k is the k-th
// blast time T[k]; while playing, t = T[k] + (time since the frame started) / (ms per minute),
// capped at T[k+1]. "ms per minute" is chosen so the whole example lasts FIRE_TOTAL_MS at 1×.
//
// Drawing: pipes, flames and bunks are SVG; names, times, lengths and the clock are HTML laid
// over the SVG at the same positions, so they stay readable on phones and can use real
// strikethrough for old times.

import { motion } from 'motion/react';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  dijkstra,
  fireFrames,
  pipeFire,
  stepFrames,
  timesAt,
  type DijkstraResult,
} from '../../lib/graph';
import type { GraphFireDiagram as GraphFireData } from '../../types/lesson';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { useFrames, type Frames } from './animation/useFrames';
import { useElementWidth } from './useElementWidth';

const W = 640;
/** Drawing height: wide panels 640×400; narrow panels (phones) are taller, so the bunks spread
 * out vertically and their labels do not pile up. Positions are percentages, so this is safe. */
const H_WIDE = 400;
const H_NARROW = 620;
const NARROW_BELOW = 520;
const PAD_X = 60;
const PAD_Y = 52;
/** The whole fire example lasts this long at 1× speed (the prompt asks for 6–10 s). */
const FIRE_TOTAL_MS = 8000;

const px = (x: number) => PAD_X + (x / 100) * (W - 2 * PAD_X);

export function GraphFireDiagram({ diagram }: { diagram: GraphFireData }) {
  const [source, setSource] = useState(diagram.source);
  // A new source = a new story: `key` restarts the animation from frame 1.
  return (
    <GraphFireView
      key={source}
      diagram={diagram}
      source={source}
      onPickSource={diagram.interactiveSource ? setSource : undefined}
    />
  );
}

interface ViewProps {
  diagram: GraphFireData;
  source: string;
  onPickSource?: (id: string) => void;
}

/** What every bunk shows in the current frame. */
interface NodeState {
  /** Values given so far; the last is current, the others are struck through. */
  values: number[];
  blasted: boolean;
  /** steps mode: blasted in this frame. */
  current: boolean;
  /** steps mode: its time went down in this frame. */
  updated: boolean;
  /** distances mode: not revealed yet. */
  hidden: boolean;
}

function GraphFireView({ diagram, source, onPickSource }: ViewProps) {
  const { nodes, edges, mode } = diagram;
  const result = useMemo(() => dijkstra(nodes, edges, source), [nodes, edges, source]);
  const name = (id: string) => diagram.labels?.[id] ?? id;
  const prefix = diagram.labelPrefix ?? 't=';

  // ----- frames for each mode -----
  const fire = useMemo(() => fireFrames(result), [result]);
  const steps = useMemo(() => stepFrames(result, source), [result, source]);
  const times = useMemo(() => fire.map((f) => f.t), [fire]);
  const maxT = times[times.length - 1] ?? 0;
  const msPerMinute = maxT > 0 ? FIRE_TOTAL_MS / maxT : 1000;
  // Wait after each blast frame = minutes until the next blast × ms per minute (constant speed).
  const durations = useMemo(
    () => (mode === 'fire' ? times.slice(1).map((t, k) => (t - (times[k] ?? 0)) * msPerMinute) : undefined),
    [mode, times, msPerMinute],
  );
  const frameCount = mode === 'fire' ? fire.length : mode === 'steps' ? steps.length : result.order.length;
  const frames = useFrames(frameCount, diagram.animation, durations);
  const t = useFireClock(mode === 'fire', frames, times, msPerMinute);

  // ----- the state of every bunk in this frame -----
  const state = useMemo(
    () => nodeStates(mode, result, steps, frames.frame, t, nodes.map((n) => n.id)),
    [mode, result, steps, frames.frame, t, nodes],
  );

  const [ref, panelWidth] = useElementWidth<HTMLDivElement>();
  const H = panelWidth !== null && panelWidth < NARROW_BELOW ? H_NARROW : H_WIDE;
  const py = (y: number) => PAD_Y + (y / 100) * (H - 2 * PAD_Y);
  /** Position helper for the HTML overlay: centred on SVG point (x, y). */
  const at = (x: number, y: number): CSSProperties => ({ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` });
  const scale = panelWidth ? panelWidth / W : 1;
  const r = Math.min(28, Math.max(17, 13 / scale)); // never smaller than ~26 px across on screen
  const pipe = Math.max(9, 7 / scale);
  const caption = captionFor(mode, frames.frame, fire, steps, result, name, source);

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const focus = diagram.focusNode;
  const focusFires = focus ? focusRace(result, edges, focus) : [];
  const revealed = new Set(mode === 'distances' ? result.order.slice(0, frames.frame + 1) : []);
  const stepRound = mode === 'steps' ? steps[frames.frame]?.round ?? null : null;

  return (
    <AnimatedDiagram frames={frames} caption={caption}>
      <div className="gf">
        {onPickSource && (
          <p className="gf-pick-hint">
            Tap a bunk to start the fire there. Fire starts at <strong>{name(source)}</strong>.
          </p>
        )}
        <div className="gf-map" ref={ref}>
          <svg className="gf-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={describe(state, name, prefix)}>
            <defs>
              <radialGradient id={`flame-${diagram.source}`}>
                <stop offset="0%" stopColor="#fff6c2" />
                <stop offset="45%" stopColor="#ffb02e" />
                <stop offset="100%" stopColor="#ff6a00" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Pipes: a double line (outer stroke + a paper-coloured core) */}
            {edges.map((e, k) => {
              const a = byId.get(e.from);
              const b = byId.get(e.to);
              if (!a || !b) return null;
              const x1 = px(a.x), y1 = py(a.y), x2 = px(b.x), y2 = py(b.y);
              const inTree =
                mode === 'distances' &&
                ((result.parent[e.to] === e.from && revealed.has(e.to)) || (result.parent[e.from] === e.to && revealed.has(e.from)));
              const relaxed = stepRound !== null && stepRound.updates.some((u) =>
                (u.id === e.to && stepRound.blasted === e.from) || (u.id === e.from && stepRound.blasted === e.to));
              const towardFocus = focus !== undefined && (e.to === focus || e.from === focus);
              return (
                <g key={k}>
                  <line className="gf-pipe" x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={pipe} />
                  <line className="gf-pipe-core" x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={pipe * 0.42} />
                  {inTree && <line className="gf-tree" x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={pipe * 0.8} />}
                  {(relaxed || (towardFocus && mode === 'fire')) && (
                    <line className={relaxed ? 'gf-relax' : 'gf-focus-pipe'} x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={pipe * 1.5} />
                  )}
                  {mode === 'fire' && (
                    <PipeFlames
                      x1={x1} y1={y1} x2={x2} y2={y2}
                      w={e.w}
                      du={result.dist[e.from] ?? Infinity}
                      dv={result.dist[e.to] ?? Infinity}
                      t={t}
                      core={pipe * 0.42}
                      flame={`url(#flame-${diagram.source})`}
                      head={pipe * 1.35}
                    />
                  )}
                </g>
              );
            })}

            {/* Bunks */}
            {nodes.map((node) => {
              const s = state.get(node.id);
              const cx = px(node.x), cy = py(node.y);
              const waiting = mode === 'steps' && s && !s.blasted && s.values.length === 0;
              return (
                <g key={node.id} className={`gf-node${s?.blasted ? ' is-blasted' : ''}${s?.current ? ' is-current' : ''}${waiting ? ' is-waiting' : ''}${s?.hidden ? ' is-hidden' : ''}`}>
                  {s?.blasted && mode !== 'distances' && <circle className="gf-halo" cx={cx} cy={cy} r={r + pipe * 0.7} />}
                  {s?.blasted && mode === 'fire' && !frames.reducedMotion && (
                    <motion.circle
                      className="gf-burst"
                      cx={cx}
                      cy={cy}
                      initial={{ r, opacity: 0.9 }}
                      animate={{ r: r * 2.4, opacity: 0 }}
                      transition={{ duration: 0.6, ease: 'easeOut' }}
                    />
                  )}
                  <circle className="gf-bunk" cx={cx} cy={cy} r={r} />
                </g>
              );
            })}
          </svg>

          {/* HTML labels over the drawing (same positions, readable size on every screen) */}
          <div className="gf-overlay" aria-hidden="true">
            {mode === 'fire' && (
              <span className="gf-clock">
                t = <strong>{Math.floor(t + 1e-6)}</strong> min
              </span>
            )}
            {edges.map((e, k) => {
              const a = byId.get(e.from);
              const b = byId.get(e.to);
              if (!a || !b) return null;
              return (
                <span key={k} className="gf-len" style={at((px(a.x) + px(b.x)) / 2, (py(a.y) + py(b.y)) / 2)}>
                  {e.w}
                  {diagram.edgeLabelSuffix ?? ''}
                </span>
              );
            })}
            {nodes.map((node) => {
              const s = state.get(node.id);
              const below = node.y <= 60;
              const offset = `${r * scale + 5}px`;
              return (
                <div key={node.id}>
                  <span className="gf-name" style={at(px(node.x), py(node.y))}>
                    {node.id === source && diagram.sourceLabel && <span className="gf-source-label">{diagram.sourceLabel}</span>}
                    {name(node.id)}
                  </span>
                  {s && s.values.length > 0 && !s.hidden && (
                    <span
                      className={`gf-time${s.blasted ? ' is-final' : ' is-guess'}${s.updated ? ' is-updated' : ''}`}
                      style={{
                        ...at(px(node.x), py(node.y)),
                        transform: below ? `translate(-50%, ${offset})` : `translate(-50%, calc(-100% - ${offset}))`,
                      }}
                    >
                      {prefix}
                      {s.values.map((v, i) =>
                        i < s.values.length - 1 ? (
                          <s key={i} className="gf-old">
                            {v}
                          </s>
                        ) : (
                          <b key={i}>{v}</b>
                        ),
                      )}
                    </span>
                  )}
                </div>
              );
            })}
            {focus &&
              mode === 'fire' &&
              focusFires.map((f) => {
                const a = byId.get(f.from);
                const b = byId.get(focus);
                if (!a || !b || t < f.startsAt) return null;
                // a little past the middle of the pipe, clear of the focus bunk's own time label
                const x = px(a.x) + (px(b.x) - px(a.x)) * 0.55;
                const y = py(a.y) + (py(b.y) - py(a.y)) * 0.55;
                const decided = t >= (result.dist[focus] ?? Infinity);
                return (
                  <span key={f.from} className={`gf-arrival${decided && f.wins ? ' is-winner' : ''}${decided && !f.wins ? ' is-loser' : ''}`} style={at(x, y)}>
                    arrives {f.arrives}
                    {decided && f.wins ? ' ✓ wins' : ''}
                  </span>
                );
              })}
          </div>

          {onPickSource &&
            nodes.map((node) => (
              <button
                key={node.id}
                type="button"
                className={`gf-pick${node.id === source ? ' is-source' : ''}`}
                style={{ ...at(px(node.x), py(node.y)), width: `${r * 2 * scale + 8}px`, height: `${r * 2 * scale + 8}px` }}
                aria-label={`Start the fire at ${name(node.id)}`}
                aria-pressed={node.id === source}
                onClick={() => onPickSource(node.id)}
              />
            ))}
        </div>

        {focus && mode === 'fire' && (
          <FocusPanel focus={focus} fires={focusFires} t={t} result={result} name={name} />
        )}
        {diagram.showTable && <BlastTable nodes={nodes.map((n) => n.id)} state={state} name={name} />}
        {diagram.showLegend && <Legend />}
      </div>
    </AnimatedDiagram>
  );
}

/** The fire clock: smooth while playing, exact on each blast frame. */
function useFireClock(enabled: boolean, frames: Frames, times: number[], msPerMinute: number): number {
  const [tick, setTick] = useState<{ frame: number; elapsed: number }>({ frame: -1, elapsed: 0 });
  const { playing, frame, speed } = frames;
  useEffect(() => {
    if (!enabled || !playing) return;
    const start = performance.now();
    let raf = 0;
    const loop = () => {
      setTick({ frame, elapsed: performance.now() - start });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [enabled, playing, frame, speed]);

  const base = times[frame] ?? 0;
  const next = times[frame + 1] ?? base;
  if (!enabled || !playing || tick.frame !== frame) return base;
  return Math.min(next, base + (tick.elapsed * speed) / msPerMinute);
}

function nodeStates(
  mode: GraphFireData['mode'],
  result: DijkstraResult,
  steps: ReturnType<typeof stepFrames>,
  frame: number,
  t: number,
  ids: string[],
): Map<string, NodeState> {
  const map = new Map<string, NodeState>();
  for (const id of ids) {
    const dist = result.dist[id] ?? Infinity;
    if (mode === 'fire') {
      map.set(id, { values: timesAt(result, id, t + 1e-9), blasted: dist <= t + 1e-9, current: false, updated: false, hidden: false });
    } else if (mode === 'steps') {
      const f = steps[frame];
      map.set(id, {
        values: f?.times[id] ?? [],
        blasted: f?.blasted.includes(id) ?? false,
        current: f?.round?.blasted === id,
        updated: f?.round?.updates.some((u) => u.id === id) ?? false,
        hidden: false,
      });
    } else {
      const shown = result.order.indexOf(id) <= frame;
      map.set(id, { values: [dist], blasted: shown, current: false, updated: false, hidden: !shown });
    }
  }
  return map;
}

interface FlamesProps {
  x1: number; y1: number; x2: number; y2: number;
  w: number; du: number; dv: number; t: number;
  core: number; head: number; flame: string;
}

/** The burnt part of one pipe (orange core) and a glowing flame at each moving fire front. */
function PipeFlames({ x1, y1, x2, y2, w, du, dv, t, core, head, flame }: FlamesProps) {
  const f = pipeFire(w, du, dv, t);
  const point = (km: number) => ({ x: x1 + ((x2 - x1) * km) / w, y: y1 + ((y2 - y1) * km) / w });
  const a = point(f.burntFromStart);
  const b = point(w - f.burntFromEnd);
  return (
    <g>
      {f.burntFromStart > 0 && <line className="gf-burnt" x1={x1} y1={y1} x2={a.x} y2={a.y} strokeWidth={core} />}
      {f.burntFromEnd > 0 && <line className="gf-burnt" x1={x2} y1={y2} x2={b.x} y2={b.y} strokeWidth={core} />}
      {f.headFromStart !== null && <circle className="gf-flame" cx={a.x} cy={a.y} r={head} fill={flame} />}
      {f.headFromEnd !== null && <circle className="gf-flame" cx={b.x} cy={b.y} r={head} fill={flame} />}
    </g>
  );
}

interface FocusFire {
  from: string;
  startsAt: number;
  arrives: number;
  w: number;
  wins: boolean;
}

/** Every fire heading to the focus bunk (from neighbours that blast before it), and the winner. */
function focusRace(result: DijkstraResult, edges: GraphFireData['edges'], focus: string): FocusFire[] {
  const target = result.dist[focus] ?? Infinity;
  const fires = edges
    .filter((e) => e.from === focus || e.to === focus)
    .map((e) => {
      const from = e.from === focus ? e.to : e.from;
      const startsAt = result.dist[from] ?? Infinity;
      return { from, startsAt, arrives: startsAt + e.w, w: e.w, wins: false };
    })
    .filter((f) => f.startsAt < target)
    .sort((a, b) => a.arrives - b.arrives);
  if (fires[0]) fires[0].wins = true;
  return fires;
}

function FocusPanel({ focus, fires, t, result, name }: { focus: string; fires: FocusFire[]; t: number; result: DijkstraResult; name: (id: string) => string }) {
  const decided = t >= (result.dist[focus] ?? Infinity);
  return (
    <div className="gf-focus">
      <p className="gf-focus__title">Fires heading to {name(focus)}</p>
      <ul>
        {fires.map((f) => {
          const started = t >= f.startsAt;
          return (
            <li key={f.from} className={`${started ? 'is-started' : ''}${decided && f.wins ? ' is-winner' : ''}${decided && !f.wins ? ' is-loser' : ''}`}>
              from {name(f.from)}: {f.startsAt} + {f.w} = <strong>{f.arrives}</strong>
              {!started && <span className="gf-focus__note"> (not started yet)</span>}
              {decided && f.wins && <span className="gf-focus__win"> ✓ wins: first to arrive</span>}
              {decided && !f.wins && <span className="gf-focus__note"> too late: {name(focus)} has already blasted</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function BlastTable({ nodes, state, name }: { nodes: string[]; state: Map<string, NodeState>; name: (id: string) => string }) {
  return (
    <div className="gf-table-wrap" tabIndex={0} role="region" aria-label="Blast times table">
      <table className="gf-table">
        <tbody>
          <tr>
            <th scope="row"># bunks :</th>
            {nodes.map((id) => (
              <td key={id}>{name(id)}</td>
            ))}
          </tr>
          <tr>
            <th scope="row">Time :</th>
            {nodes.map((id) => {
              const s = state.get(id);
              return <td key={id} className="gf-table__time">{s?.blasted ? s.values[s.values.length - 1] : ''}</td>;
            })}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function Legend() {
  return (
    <ul className="gf-legend">
      <li>
        <svg width="22" height="22" aria-hidden="true">
          <circle cx="11" cy="11" r="8" className="gf-bunk" />
        </svg>
        petrol pump (bunk)
      </li>
      <li>
        <svg width="40" height="16" aria-hidden="true">
          <line x1="2" y1="8" x2="38" y2="8" className="gf-pipe" strokeWidth="8" />
          <line x1="2" y1="8" x2="38" y2="8" className="gf-pipe-core" strokeWidth="3.4" />
        </svg>
        petrol pipe
      </li>
      <li>
        <span className="gf-legend__speed">🔥</span>1 km / min
      </li>
    </ul>
  );
}

function captionFor(
  mode: GraphFireData['mode'],
  frame: number,
  fire: ReturnType<typeof fireFrames>,
  steps: ReturnType<typeof stepFrames>,
  result: DijkstraResult,
  name: (id: string) => string,
  source: string,
): string | undefined {
  if (mode === 'fire') {
    const f = fire[frame];
    if (!f) return undefined;
    const who = f.blasts.map(name).join(' and ');
    return `t = ${f.t}: ${who} blast${f.blasts.length > 1 ? '' : 's'}${f.t === 0 ? ' (the source)' : ''}.`;
  }
  if (mode === 'steps') {
    const f = steps[frame];
    if (!f) return undefined;
    if (!f.round) return `Start: every bunk is waiting. The source ${name(source)} has time 0, so it is blasted first.`;
    const { blasted, time, updates } = f.round;
    const changes = updates.map((u) => `${name(u.id)} ${u.from === null ? '' : `${u.from} → `}${u.to}`).join(', ');
    const done = f.blasted.length === Object.keys(result.dist).length ? ' All bunks blasted.' : '';
    return `Step ${frame}: blast ${name(blasted)}, the bunk with the least time (${time}). ${
      changes ? `Update its neighbours: ${changes}.` : 'No neighbour gets a smaller time.'
    }${done}`;
  }
  return undefined;
}

function describe(state: Map<string, NodeState>, name: (id: string) => string, prefix: string): string {
  const parts = [...state.entries()]
    .filter(([, s]) => !s.hidden)
    .map(([id, s]) => {
      if (s.values.length === 0) return `${name(id)}: no time yet`;
      const current = s.values[s.values.length - 1];
      const old = s.values.slice(0, -1);
      return `${name(id)}: ${prefix} ${current}${s.blasted ? ', blasted' : ', expected'}${old.length ? ` (earlier ${old.join(', ')})` : ''}`;
    });
  return 'Petrol bunks and pipes. ' + parts.join('; ');
}
