import { describe, expect, it } from 'vitest';
import { dijkstra, fireEvents, fireFrames, isConnected, pipeFire, stepFrames, timesAt } from './graph';

// Nodes and edges copied from the Class 2 lesson file (steps fire-2, fire-3 and fire-5).
const EX1 = {
  nodes: [{ id: 'b1', x: 8, y: 55 }, { id: 'b2', x: 38, y: 55 }, { id: 'b3', x: 70, y: 12 }, { id: 'b4', x: 70, y: 92 }],
  edges: [{ from: 'b1', to: 'b2', w: 5 }, { from: 'b2', to: 'b3', w: 10 }, { from: 'b2', to: 'b4', w: 20 }],
};
const EX2 = {
  nodes: [{ id: 'b1', x: 8, y: 50 }, { id: 'b2', x: 38, y: 50 }, { id: 'b3', x: 70, y: 10 }, { id: 'b4', x: 70, y: 90 }],
  edges: [{ from: 'b1', to: 'b2', w: 10 }, { from: 'b2', to: 'b3', w: 30 }, { from: 'b2', to: 'b4', w: 20 }, { from: 'b4', to: 'b3', w: 5 }],
};
const EX3 = {
  nodes: [{ id: 'b1', x: 6, y: 50 }, { id: 'b2', x: 40, y: 50 }, { id: 'b3', x: 22, y: 8 }, { id: 'b4', x: 26, y: 92 }, { id: 'b5', x: 70, y: 50 }, { id: 'b6', x: 82, y: 8 }],
  edges: [{ from: 'b1', to: 'b3', w: 15 }, { from: 'b1', to: 'b2', w: 10 }, { from: 'b1', to: 'b4', w: 5 }, { from: 'b3', to: 'b6', w: 10 }, { from: 'b2', to: 'b6', w: 20 }, { from: 'b2', to: 'b5', w: 30 }, { from: 'b2', to: 'b4', w: 2 }, { from: 'b4', to: 'b5', w: 40 }, { from: 'b5', to: 'b6', w: 5 }],
};

const times = (ex: typeof EX1) => {
  const r = dijkstra(ex.nodes, ex.edges, 'b1');
  return ex.nodes.map((n) => r.dist[n.id]);
};
const historyOf = (ex: typeof EX1, id: string) => dijkstra(ex.nodes, ex.edges, 'b1').history[id]?.map((e) => e.value);

describe('dijkstra: blast times from the notes', () => {
  it('Ex1: b1 0, b2 5, b3 15, b4 25', () => {
    expect(times(EX1)).toEqual([0, 5, 15, 25]);
  });
  it('Ex2: b1 0, b2 10, b3 35, b4 30', () => {
    expect(times(EX2)).toEqual([0, 10, 35, 30]);
  });
  it('Ex3: b1 0, b2 7, b3 15, b4 5, b5 30, b6 25', () => {
    expect(times(EX3)).toEqual([0, 7, 15, 5, 30, 25]);
  });
  it('Ex3 blast order: b1, b4, b2, b3, b6, b5', () => {
    expect(dijkstra(EX3.nodes, EX3.edges, 'b1').order).toEqual(['b1', 'b4', 'b2', 'b3', 'b6', 'b5']);
  });
});

describe('dijkstra: update histories (the crossed-out times in the notes)', () => {
  it('Ex3: b2 10 → 7, b5 45 → 37 → 30, b6 27 → 25', () => {
    expect(historyOf(EX3, 'b2')).toEqual([10, 7]);
    expect(historyOf(EX3, 'b5')).toEqual([45, 37, 30]);
    expect(historyOf(EX3, 'b6')).toEqual([27, 25]);
  });
  it('Ex2: b3 40 → 35', () => {
    expect(historyOf(EX2, 'b3')).toEqual([40, 35]);
  });
  it('Ex3: shortest-path tree (who lit each bunk)', () => {
    expect(dijkstra(EX3.nodes, EX3.edges, 'b1').parent).toEqual({ b1: null, b4: 'b1', b2: 'b4', b3: 'b1', b6: 'b3', b5: 'b6' });
  });
});

describe('fire mode', () => {
  it('Ex3 frames at t = 0, 5, 7, 15, 25, 30 (b1, b4, b2, b3, b6, b5)', () => {
    const frames = fireFrames(dijkstra(EX3.nodes, EX3.edges, 'b1'));
    expect(frames.map((f) => [f.t, f.blasts.join()])).toEqual([[0, 'b1'], [5, 'b4'], [7, 'b2'], [15, 'b3'], [25, 'b6'], [30, 'b5']]);
  });
  it('while the fire is on its way, b5 shows 45, then 45 37, then 45 37 30', () => {
    const r = dijkstra(EX3.nodes, EX3.edges, 'b1');
    expect(timesAt(r, 'b5', 4)).toEqual([]);
    expect(timesAt(r, 'b5', 6)).toEqual([45]);
    expect(timesAt(r, 'b5', 10)).toEqual([45, 37]);
    expect(timesAt(r, 'b5', 26)).toEqual([45, 37, 30]);
  });
  it('pipe b2–b3 in Ex2 (30 km, blasts at 10 and 35): fires meet 27.5 km from b2 at t = 37.5', () => {
    expect(pipeFire(30, 10, 35, 20)).toEqual({ burntFromStart: 10, burntFromEnd: 0, headFromStart: 10, headFromEnd: null });
    expect(pipeFire(30, 10, 35, 36)).toMatchObject({ burntFromStart: 26, burntFromEnd: 1, headFromStart: 26, headFromEnd: 29 });
    expect(pipeFire(30, 10, 35, 40)).toEqual({ burntFromStart: 27.5, burntFromEnd: 2.5, headFromStart: null, headFromEnd: null });
  });
  it('a pipe whose fire lights the far bunk burns end to end', () => {
    expect(pipeFire(5, 0, 5, 5)).toEqual({ burntFromStart: 5, burntFromEnd: 0, headFromStart: null, headFromEnd: null });
  });
});

describe('steps mode', () => {
  it('every frame blasts exactly one bunk, the one with the least time', () => {
    const r = dijkstra(EX3.nodes, EX3.edges, 'b1');
    const frames = stepFrames(r, 'b1');
    expect(frames).toHaveLength(6);
    expect(frames.map((f) => f.round?.blasted)).toEqual(['b1', 'b4', 'b2', 'b3', 'b6', 'b5']);
    for (let k = 0; k < frames.length; k++) {
      const frame = frames[k];
      expect(frame?.blasted.length).toBe(k + 1);
      const prev = frames[k - 1];
      if (!prev) continue;
      const id = frame?.round?.blasted ?? '';
      const candidates = Object.entries(prev.times).filter(([n]) => !prev.blasted.includes(n));
      const least = Math.min(...candidates.map(([, v]) => v.at(-1) ?? Infinity));
      expect(prev.times[id]?.at(-1)).toBe(least);
    }
    expect(frames[5]?.times.b5).toEqual([45, 37, 30]);
  });
});

describe('fire events', () => {
  it('Ex3: b5 is updated 45 → 37 → 30, b2 10 → 7; ends with "end"', () => {
    const r = dijkstra(EX3.nodes, EX3.edges, 'b1');
    const events = fireEvents(r, EX3.edges, 'b1');
    const updates = events.filter((e) => e.kind === 'update').map((e) => `${e.v} ${e.old}→${e.arrives}`);
    expect(updates).toEqual(['b2 10→7', 'b5 45→37', 'b6 27→25', 'b5 37→30']);
    expect(events[0]?.kind).toBe('start');
    expect(events.at(-1)?.kind).toBe('end');
    expect(events.filter((e) => e.kind === 'blast').map((e) => `${e.v}@${e.t}`)).toEqual(['b4@5', 'b2@7', 'b3@15', 'b6@25', 'b5@30']);
  });
});

describe('isConnected', () => {
  it('the lesson graphs are connected; a lonely node is not', () => {
    expect(isConnected(EX3.nodes, EX3.edges)).toBe(true);
    expect(isConnected([...EX1.nodes, { id: 'b9', x: 0, y: 0 }], EX1.edges)).toBe(false);
  });
});
