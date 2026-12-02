// The maths behind `graph-fire` ("Fire at Petrol Bunk", Class 2). Every blast time is COMPUTED
// here (Dijkstra's algorithm), never typed in, and unit-tested against the notes (graph.test.ts).
//
// The story from the notes: fire burns along a pipe at 1 km/min. When fire reaches a bunk, the
// bunk blasts and fire starts running into every pipe joined to it. The blast time of a bunk is
// its shortest distance from the source, and the notes' "# Steps" are Dijkstra's algorithm:
//   till all bunks are blasted: 1. blast the bunk with the least time
//                               2. from it, update the times of its neighbours.

export interface GraphNode {
  id: string;
  x: number;
  y: number;
}

export interface GraphEdge {
  from: string;
  to: string;
  w: number;
}

/** One value a bunk was given: `value` (its expected time), written when a neighbour blasted at `at`. */
export interface TimeEntry {
  value: number;
  at: number;
}

/** What happens in one round of the notes' steps. */
export interface Round {
  /** The bunk blasted in this round (the unblasted one with the least time). */
  blasted: string;
  time: number;
  /** Neighbours whose time went down (from = old time, or null if it had none). */
  updates: { id: string; from: number | null; to: number }[];
}

export interface DijkstraResult {
  /** Final blast time (shortest distance) of every bunk. */
  dist: Record<string, number>;
  /** Bunks in the order they blast. */
  order: string[];
  /** Every value each bunk was given, in order; the last one is final. b5 (Ex3): 45, 37, 30. */
  history: Record<string, TimeEntry[]>;
  /** The neighbour whose fire arrived first (shortest-path tree); null for the source. */
  parent: Record<string, string | null>;
  rounds: Round[];
}

/** Neighbours of every node (pipes are undirected). */
export function adjacency(edges: readonly GraphEdge[]): Map<string, { to: string; w: number }[]> {
  const map = new Map<string, { to: string; w: number }[]>();
  const add = (a: string, b: string, w: number) => {
    const list = map.get(a) ?? [];
    list.push({ to: b, w });
    map.set(a, list);
  };
  for (const e of edges) {
    add(e.from, e.to, e.w);
    add(e.to, e.from, e.w);
  }
  return map;
}

export function dijkstra(nodes: readonly GraphNode[], edges: readonly GraphEdge[], source: string): DijkstraResult {
  const adj = adjacency(edges);
  const time: Record<string, number> = { [source]: 0 };
  const history: Record<string, TimeEntry[]> = { [source]: [{ value: 0, at: 0 }] };
  const parent: Record<string, string | null> = { [source]: null };
  const done = new Set<string>();
  const order: string[] = [];
  const rounds: Round[] = [];

  while (order.length < nodes.length) {
    // 1. Blast the unblasted bunk with the least time (ties: the first in the node list).
    let next: string | null = null;
    for (const node of nodes) {
      const t = time[node.id];
      if (done.has(node.id) || t === undefined) continue;
      if (next === null || t < (time[next] ?? Infinity)) next = node.id;
    }
    if (next === null) break; // not connected (the schema forbids this)
    const at = time[next] ?? 0;
    done.add(next);
    order.push(next);

    // 2. Fire goes to its neighbours: update their time if this fire arrives earlier.
    const updates: Round['updates'] = [];
    for (const { to, w } of adj.get(next) ?? []) {
      if (done.has(to)) continue;
      const arrives = at + w;
      const old = time[to];
      if (old === undefined || arrives < old) {
        time[to] = arrives;
        parent[to] = next;
        (history[to] ??= []).push({ value: arrives, at });
        updates.push({ id: to, from: old ?? null, to: arrives });
      }
    }
    rounds.push({ blasted: next, time: at, updates });
  }

  return { dist: time, order, history, parent, rounds };
}

/** Fire mode: one frame per distinct blast time, with the bunks that blast at that moment. */
export function fireFrames(result: DijkstraResult): { t: number; blasts: string[] }[] {
  const frames: { t: number; blasts: string[] }[] = [];
  for (const id of result.order) {
    const t = result.dist[id] ?? 0;
    const last = frames[frames.length - 1];
    if (last && last.t === t) last.blasts.push(id);
    else frames.push({ t, blasts: [id] });
  }
  return frames;
}

export interface StepFrame {
  /** null on the first frame (nothing blasted yet). */
  round: Round | null;
  /** Bunks blasted so far (including this frame's). */
  blasted: string[];
  /** Values each bunk has been given so far (old ones are shown struck through). */
  times: Record<string, number[]>;
}

/**
 * Steps mode (the notes' "# Steps"): one frame per round: blast the bunk with the least time,
 * update its neighbours. So every frame blasts exactly one bunk.
 */
export function stepFrames(result: DijkstraResult, source: string): StepFrame[] {
  const times: Record<string, number[]> = { [source]: [0] };
  const frames: StepFrame[] = [];
  const blasted: string[] = [];
  for (const round of result.rounds) {
    blasted.push(round.blasted);
    for (const u of round.updates) (times[u.id] ??= []).push(u.to);
    frames.push({ round, blasted: [...blasted], times: cloneTimes(times) });
  }
  return frames;
}

function cloneTimes(times: Record<string, number[]>): Record<string, number[]> {
  return Object.fromEntries(Object.entries(times).map(([k, v]) => [k, [...v]]));
}

/** The values a bunk shows at time t in fire mode: every entry written by then (last = current). */
export function timesAt(result: DijkstraResult, id: string, t: number): number[] {
  return (result.history[id] ?? []).filter((e) => e.at <= t).map((e) => e.value);
}

/**
 * Where the fire is inside one pipe of length w at time t, when its ends blast at du and dv.
 * Fire enters from each end when that end blasts and moves at 1 km/min; two fires stop where
 * they meet, at (w + dv − du) / 2 km from the start.
 *   burntFromStart / burntFromEnd: km burnt from each end
 *   headFromStart / headFromEnd: km position of a moving flame, or null if that fire is not moving
 */
export function pipeFire(w: number, du: number, dv: number, t: number) {
  const meet = Math.min(w, Math.max(0, (w + dv - du) / 2)); // from the start
  const fromStart = Math.min(Math.max(0, t - du), meet);
  const fromEnd = Math.min(Math.max(0, t - dv), w - meet);
  return {
    burntFromStart: fromStart,
    burntFromEnd: fromEnd,
    headFromStart: t > du && fromStart < meet ? fromStart : null,
    headFromEnd: t > dv && fromEnd < w - meet ? w - fromEnd : null,
  };
}

/** True when every node can be reached from the first one (pipes are undirected). */
export function isConnected(nodes: readonly GraphNode[], edges: readonly GraphEdge[]): boolean {
  const first = nodes[0];
  if (!first) return true;
  const adj = adjacency(edges);
  const seen = new Set([first.id]);
  const queue = [first.id];
  while (queue.length > 0) {
    const id = queue.shift() as string;
    for (const { to } of adj.get(id) ?? []) {
      if (!seen.has(to)) {
        seen.add(to);
        queue.push(to);
      }
    }
  }
  return nodes.every((n) => seen.has(n.id));
}

// ---------- fire mode as a list of events (for frame-by-frame narration) ----------

export type FireEventKind = 'start' | 'setout' | 'update' | 'slower' | 'blast' | 'end';

export interface FireEvent {
  kind: FireEventKind;
  /** Clock time of the event. */
  t: number;
  /** The bunk the event is about (blasting, or the one a fire heads to). */
  v: string;
  /** Where the fire comes from (setout / update / slower / blast). */
  u: string | null;
  /** Blast time of u (setout / update / slower). */
  tu: number;
  /** Pipe length (setout / update / slower). */
  w: number;
  /** Arrival time of this fire (setout / update / slower). */
  arrives: number;
  /** Previous best expected time of v (update / slower). */
  old: number | null;
  /** After this event: the values each bunk shows (old ones struck through) and who has blasted. */
  times: Record<string, number[]>;
  blasted: string[];
}

/**
 * The fire story event by event: at each blast (in time order), the bunk blasts, then fire sets
 * out into each pipe towards every bunk that has not blasted yet. Each of those fires either is the
 * first one heading there (setout), is faster than the time the bunk expected (update, the old
 * time is struck through), or is slower (ignored). Ends with "all bunks have blasted".
 */
export function fireEvents(result: DijkstraResult, edges: readonly GraphEdge[], source: string): FireEvent[] {
  const adj = adjacency(edges);
  const best: Record<string, number> = {};
  const times: Record<string, number[]> = {};
  const blasted: string[] = [];
  const events: FireEvent[] = [];
  const push = (e: Omit<FireEvent, 'times' | 'blasted'>) =>
    events.push({ ...e, times: cloneTimes(times), blasted: [...blasted] });

  for (const u of result.order) {
    const t = result.dist[u] ?? 0;
    blasted.push(u);
    if (u === source) times[u] = [0];
    push({ kind: u === source ? 'start' : 'blast', t, v: u, u: result.parent[u] ?? null, tu: t, w: 0, arrives: t, old: null });
    for (const { to: x, w } of adj.get(u) ?? []) {
      if (blasted.includes(x)) continue;
      const arrives = t + w;
      const old = best[x];
      if (old === undefined) {
        best[x] = arrives;
        times[x] = [arrives];
        push({ kind: 'setout', t, v: x, u, tu: t, w, arrives, old: null });
      } else if (arrives < old) {
        best[x] = arrives;
        (times[x] ??= []).push(arrives);
        push({ kind: 'update', t, v: x, u, tu: t, w, arrives, old });
      } else {
        push({ kind: 'slower', t, v: x, u, tu: t, w, arrives, old });
      }
    }
  }
  const last = events[events.length - 1];
  push({ kind: 'end', t: last?.t ?? 0, v: last?.v ?? source, u: null, tu: 0, w: 0, arrives: 0, old: null });
  return events;
}
