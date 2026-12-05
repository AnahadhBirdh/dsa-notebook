// `loop-machine` (docs/LEARN_MODE.md): a loop as a machine on a number track. The token is the loop
// variable; a gate checks the condition; the body box runs; the update arrow moves the token.

import type { KindSpec, SceneState } from '../types';

const CONDS = ['<', '<=', '>', '>='] as const;
const UPDATES = ['++', '--', '*2', '/2'] as const;

const passes = (v: number, cond: string, bound: number) => (cond === '<' ? v < bound : cond === '<=' ? v <= bound : cond === '>' ? v > bound : v >= bound);
const step = (v: number, update: string) => (update === '++' ? v + 1 : update === '--' ? v - 1 : update === '*2' ? v * 2 : Math.trunc(v / 2));
/** The most rounds runToEnd will do (a loop that never ends stops here). */
export const MAX_ROUNDS = 10_000;

export const loopMachine: KindSpec = {
  kind: 'loop-machine',
  actions: ['init', 'check', 'body', 'update', 'round', 'iterate', 'runToEnd', 'setN'],
  anchors: ['track', 'token', 'gate', 'body', 'update', 'counter'],
  checkParams: (p) => {
    const out: string[] = [];
    if (typeof p.var !== 'string') out.push('`var` is the loop variable name');
    if (typeof p.start !== 'number') out.push('`start` is a number');
    if (!CONDS.includes(p.cond as (typeof CONDS)[number])) out.push('`cond` is one of <, <=, >, >=');
    if (typeof p.bound !== 'number' && p.bound !== 'N') out.push('`bound` is a number or "N"');
    if (!UPDATES.includes(p.update as (typeof UPDATES)[number])) out.push('`update` is one of ++, --, *2, /2');
    if (typeof p.n !== 'number') out.push('`n` is a number');
    if (typeof p.body !== 'string') out.push('`body` is the body label');
    if (!Array.isArray(p.track) || p.track.length !== 2) out.push('`track` is [from, to]');
    return out;
  },
  initial: (p) => {
    const n = p.n as number;
    return { var: p.var as string, value: null, rounds: 0, phase: 'start', checkResult: null, check: '', bound: p.bound === 'N' ? n : (p.bound as number), n, history: [] };
  },
  apply: (s0, beat, p) => {
    const s: SceneState = { ...s0, history: [...(s0.history as string[])] };
    const cond = p.cond as string;
    const update = p.update as string;
    const init = () => {
      s.value = p.start as number;
      s.phase = 'init';
      (s.history as string[]).push(String(s.value));
    };
    const check = () => {
      if (s.value === null) init();
      const v = s.value as number;
      const ok = passes(v, cond, s.bound as number);
      s.check = `${v} ${cond} ${s.bound as number}`;
      s.checkResult = ok;
      s.phase = ok ? 'check' : 'done';
      return ok;
    };
    const body = () => {
      s.rounds = (s.rounds as number) + 1;
      s.phase = 'body';
    };
    const upd = () => {
      s.value = step(s.value as number, update);
      s.phase = 'update';
      (s.history as string[]).push(String(s.value));
    };
    switch (beat.do) {
      case 'init':
        init();
        break;
      case 'check':
        check();
        break;
      case 'body':
        body();
        break;
      case 'update':
        upd();
        break;
      case 'round':
        if (check()) {
          body();
          upd();
        }
        break;
      case 'iterate':
        // to the next iteration's body: update (after a body), check, and the body if the check passes
        if (s.value === null) init();
        else if (s.phase === 'body') upd();
        if (s.phase !== 'done' && check()) body();
        break;
      case 'runToEnd':
        for (let k = 0; k < MAX_ROUNDS && s.phase !== 'done'; k++) {
          if (check()) {
            body();
            upd();
          }
        }
        break;
      case 'setN': {
        const n = Number((beat.args ?? {}).n);
        s.n = n;
        if (p.bound === 'N') s.bound = n;
        s.value = null;
        s.rounds = 0;
        s.phase = 'start';
        s.history = [];
        break;
      }
      default:
        break;
    }
    return s;
  },
};
