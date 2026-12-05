// `call-stack` (docs/LEARN_MODE.md): the call-stack boxes of Class 6.5 (LESSON_FORMAT.md,
// `callStack: "boxes"`) as a scene. A call pushes a box (newest on top) with its own variables; a
// return marks the top box with its value; the box is then popped.
import type { KindSpec, SceneState, SceneValue } from '../types';

interface Frame {
  call: string;
  vars: string;
  returns: string | null;
}

const frames = (s: SceneState) => s.frames as unknown as Frame[];

export const callStack: KindSpec = {
  kind: 'call-stack',
  actions: ['push', 'set', 'ret', 'pop'],
  anchors: ['stack', 'counter', 'top'],
  checkParams: () => [],
  initial: () => ({ frames: [], depth: 0, top: '', returned: null }),
  apply: (s0, beat) => {
    const list = frames(s0).map((f) => ({ ...f }));
    const a = beat.args ?? {};
    const s: SceneState = { ...s0 };
    const top = list[list.length - 1];
    if (beat.do === 'push') list.push({ call: String(a.call ?? ''), vars: String(a.vars ?? ''), returns: null });
    else if (beat.do === 'set' && top) top.vars = String(a.vars ?? top.vars);
    else if (beat.do === 'ret' && top) {
      top.returns = String(a.value ?? '');
      s.returned = top.returns;
    } else if (beat.do === 'pop') {
      list.pop();
      const under = list[list.length - 1];
      if (under && a.vars !== undefined) under.vars = String(a.vars);
    }
    s.frames = list as unknown as SceneValue;
    s.depth = list.length;
    s.top = list[list.length - 1]?.call ?? '';
    return s;
  },
};
