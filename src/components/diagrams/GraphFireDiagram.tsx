// `graph-fire` (animated, computed): the "Fire at Petrol Bunk" map (docs/LESSON_FORMAT.md).
// Bunks joined by petrol pipes; fire burns along a pipe at 1 km/min. Every time is computed by
// src/lib/graph.ts (Dijkstra), never typed in.
//
// Modes
//   fire       a clock runs from t = 0; fire moves along the double-line pipes; a bunk blasts when the
//              first fire arrives. Before that it shows its expected time; a faster fire that starts
//              later strikes the old time through and writes the new one next to it (t = 40 → 35).
//              Frames = the story's events (src/lib/graph.ts fireEvents: start, fire sets out, faster
//              / slower fire, blast, end), each narrated. On every event the clock holds for reading
//              time, then runs on to the next event at a constant speed (1 km/min, scaled).
//   steps      the notes' "# Steps", in short frames (src/lib/narration.ts graphStepFrames): per
//              round, one frame blasts the waiting bunk with the least time, then one frame per
//              neighbour (update / no change / already blasted), with that neighbour and its pipe
//              highlighted; last, "every bunk is blasted". Each bunk keeps its history (b5: 45 37 30).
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
import type { DijkstraResult, FireEvent } from '../../lib/graph';
import { pipeFire } from '../../lib/graph';
import { graphDistances, graphFire, graphStepFrames, type GraphStepFrame } from '../../lib/narration';
import type { GraphFireDiagram as GraphFireData } from '../../types/lesson';
import { AnimatedDiagram } from './animation/AnimatedDiagram';
import { MIN_INTERVAL_MS, useFrames, type Frames } from './animation/useFrames';
import { useNarration } from './diagramContext';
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
  /** Its time was given / went down in this frame (the label flashes). */
  updated: boolean;
  /** steps mode: the neighbour being checked in this frame. */
  checking: boolean;
  /** distances mode: not revealed yet. */
  hidden: boolean;
}

function GraphFireView({ diagram, source, onPickSource }: ViewProps) {
  const { nodes, edges, mode } = diagram;
  const name = (id: string) => diagram.labels?.[id] ?? id;
  const prefix = diagram.labelPrefix ?? 't=';

  // ----- the story, its frames and their narration (src/lib/narration.ts) -----
  const story = useMemo(() => graphFire(diagram, source), [diagram, source]);
  const result = story.result;
  const events = story.events;
  const steps = useMemo(() => graphStepFrames(diagram, source), [diagram, source]);
  const lessonNarration = useNarration(diagram);
  const narration = useMemo(() => {
    // The lesson's narration (with its intro) is for the lesson's source; "Try it" recomputes.
    if (source === diagram.source) return lessonNarration;
    return mode === 'fire' ? story.say : mode === 'steps' ? steps.map((f) => f.say) : graphDistances(diagram, source);
  }, [source, diagram, lessonNarration, mode, story, steps]);

  const times = useMemo(() => events.map((e) => e.t), [events]);
  const maxT = times[times.length - 1] ?? 0;
  const msPerMinute = maxT > 0 ? FIRE_TOTAL_MS / maxT : 1000;
  const hold = Math.max(diagram.animation?.intervalMs ?? MIN_INTERVAL_MS, MIN_INTERVAL_MS);
  // Wait after each event = reading time + the minutes until the next event × ms per minute.
  const durations = useMemo(
    () => (mode === 'fire' ? times.slice(1).map((t, k) => hold + (t - (times[k] ?? 0)) * msPerMinute) : undefined),
    [mode, times, msPerMinute, hold],
  );
  const frameCount = mode === 'fire' ? events.length : mode === 'steps' ? steps.length : result.order.length;
  const frames = useFrames(frameCount, diagram.animation, { durations });
  const t = useFireClock(mode === 'fire', frames, times, msPerMinute, hold);
  const event = mode === 'fire' ? (events[frames.frame] ?? null) : null;

  // ----- the state of every bunk in this frame -----
  const state = useMemo(
    () => nodeStates(mode, result, steps, event, frames.frame, nodes.map((n) => n.id)),
    [mode, result, steps, event, frames.frame, nodes],
  );

  const [ref, panelWidth] = useElementWidth<HTMLDivElement>();
  const narrow = panelWidth !== null && panelWidth < NARROW_BELOW;
  const H = narrow ? H_NARROW : H_WIDE;
  const py = (y: number) => PAD_Y + (y / 100) * (H - 2 * PAD_Y);
  /** Position helper for the HTML overlay: centred on SVG point (x, y). */
  const at = (x: number, y: number): CSSProperties => ({ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` });
  const scale = panelWidth ? panelWidth / W : 1;
  const r = Math.min(28, Math.max(17, 13 / scale)); // never smaller than ~26 px across on screen
  const pipe = Math.max(9, 7 / scale);

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const centre = {
    x: nodes.reduce((sum, n) => sum + px(n.x), 0) / nodes.length,
    y: nodes.reduce((sum, n) => sum + py(n.y), 0) / nodes.length,
  };
  const focus = diagram.focusNode;
  const focusFires = focus ? focusRace(result, edges, focus) : [];
  const revealed = new Set(mode === 'distances' ? result.order.slice(0, frames.frame + 1) : []);
  const stepFrame = mode === 'steps' ? (steps[frames.frame] ?? null) : null;

  // UI v2.4 tiles: the clock and how many bunks have blasted
  const blasted = [...state.values()].filter((s) => s.blasted).length;
  const tiles = [
    ...(mode === 'fire' && event ? [{ label: 'TIME', value: `t = ${event.t}` }] : []),
    { label: 'BLASTED', value: `${blasted} / ${nodes.length}` },
  ];
  return (
    <AnimatedDiagram frames={frames} narration={narration[frames.frame]} tiles={tiles}>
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
                <stop offset="0%" style={{ stopColor: 'var(--fire-1)' }} />
                <stop offset="45%" style={{ stopColor: 'var(--fire-2)' }} />
                <stop offset="100%" style={{ stopColor: 'var(--fire-3)', stopOpacity: 0 }} />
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
              const relaxed =
                (stepFrame !== null && stepFrame.neighbour !== null &&
                  ((stepFrame.blasting === e.from && stepFrame.neighbour === e.to) ||
                    (stepFrame.blasting === e.to && stepFrame.neighbour === e.from))) ||
                (event !== null && event.u !== null && event.kind !== 'blast' &&
                  ((event.u === e.from && event.v === e.to) || (event.u === e.to && event.v === e.from)));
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
                <g key={node.id} {...((mode === 'distances' && result.order[frames.frame] === node.id) || (mode === 'steps' && stepFrame?.blasting === node.id) ? { 'data-bubble-anchor': '' } : {})} className={`gf-node${s?.blasted ? ' is-blasted' : ''}${s?.current ? ' is-current' : ''}${s?.checking ? ' is-checking' : ''}${waiting ? ' is-waiting' : ''}${s?.hidden ? ' is-hidden' : ''}`}>
                  {s?.checking && <circle className="gf-check-ring" cx={cx} cy={cy} r={r + pipe * 0.9} />}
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
            {/* "arrives …" tags on the map; on narrow screens there is no room for them, and the
                "Fires heading to …" panel under the map says the same. */}
            {focus &&
              mode === 'fire' &&
              !narrow &&
              focusFires.map((f) => {
                const a = byId.get(f.from);
                const b = byId.get(focus);
                if (!a || !b || t < f.startsAt) return null;
                // Beside the middle of the pipe (its length label sits ON it), on the side facing
                // away from the centre of the map, ~40 px off on screen. Two pipes meeting at the
                // same bunk then get their tags on different sides, so the tags never collide.
                const x1 = px(a.x), y1 = py(a.y), x2 = px(b.x), y2 = py(b.y);
                const len = Math.hypot(x2 - x1, y2 - y1) || 1;
                const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
                let nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
                if (nx * (mx - centre.x) + ny * (my - centre.y) < 0) {
                  nx = -nx;
                  ny = -ny;
                }
                const side = 24 / scale;
                // A tag that would stick out of the map goes to the other side of its pipe.
                const tagWidth = (`arrives ${f.arrives} ✓ wins`.length * 7.5 + 16) / scale; // estimate, SVG units
                const sticksOut = (sx: number) => (sx > 0 ? mx + sx * side + tagWidth > W : mx + sx * side - tagWidth < 0);
                if (Math.abs(nx) >= Math.abs(ny) && sticksOut(nx)) {
                  nx = -nx;
                  ny = -ny;
                }
                const x = mx + nx * side;
                const y = my + ny * side;
                // Anchor the tag by its edge nearest the pipe, so the whole tag lies on the far side.
                const anchor =
                  Math.abs(nx) >= Math.abs(ny)
                    ? `translate(${nx > 0 ? '0' : '-100%'}, -50%)`
                    : `translate(-50%, ${ny > 0 ? '0' : '-100%'})`;
                const decided = t >= (result.dist[focus] ?? Infinity);
                return (
                  <span key={f.from} className={`gf-arrival${decided && f.wins ? ' is-winner' : ''}${decided && !f.wins ? ' is-loser' : ''}`} style={{ ...at(x, y), transform: anchor }}>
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

/**
 * The fire clock: on each event it holds for reading time (`hold` ms at 1×), then runs smoothly to
 * the next event's time at a constant speed. Exact on every frame when not playing.
 */
function useFireClock(enabled: boolean, frames: Frames, times: number[], msPerMinute: number, hold: number): number {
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
  const travelling = Math.max(0, tick.elapsed - hold / speed);
  return Math.min(next, base + (travelling * speed) / msPerMinute);
}

function nodeStates(
  mode: GraphFireData['mode'],
  result: DijkstraResult,
  steps: GraphStepFrame[],
  event: FireEvent | null,
  frame: number,
  ids: string[],
): Map<string, NodeState> {
  const map = new Map<string, NodeState>();
  for (const id of ids) {
    const dist = result.dist[id] ?? Infinity;
    if (mode === 'fire') {
      // What each bunk shows right after this event (the narration says what just changed).
      const changed = event !== null && event.v === id && (event.kind === 'setout' || event.kind === 'update');
      map.set(id, {
        values: event?.times[id] ?? [],
        blasted: event?.blasted.includes(id) ?? false,
        current: event !== null && event.v === id && (event.kind === 'blast' || event.kind === 'start'),
        updated: changed,
        checking: false,
        hidden: false,
      });
    } else if (mode === 'steps') {
      const f = steps[frame];
      const before = steps[frame - 1]?.times[id]?.length ?? 0;
      map.set(id, {
        values: f?.times[id] ?? [],
        blasted: f?.blasted.includes(id) ?? false,
        current: f?.blasting === id,
        updated: f?.kind === 'neighbour' && f.neighbour === id && (f.times[id]?.length ?? 0) > before,
        checking: f?.kind === 'neighbour' && f.neighbour === id,
        hidden: false,
      });
    } else {
      const shown = result.order.indexOf(id) <= frame;
      map.set(id, { values: [dist], blasted: shown, current: false, updated: false, checking: false, hidden: !shown });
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
    <div className="gf-table-wrap" data-scroll-x tabIndex={0} role="region" aria-label="Blast times table">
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
        <span>petrol pump (bunk)</span>
      </li>
      <li>
        <svg width="40" height="16" aria-hidden="true">
          <line x1="2" y1="8" x2="38" y2="8" className="gf-pipe" strokeWidth="8" />
          <line x1="2" y1="8" x2="38" y2="8" className="gf-pipe-core" strokeWidth="3.4" />
        </svg>
        <span>petrol pipe</span>
      </li>
      <li>
        <span className="gf-legend__speed">🔥</span>
        <span>1 km / min</span>
      </li>
    </ul>
  );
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
