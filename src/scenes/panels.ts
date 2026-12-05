// The live state panel for each scene kind (docs/UI_V2.md section 5): the scene's state as rows.
// Plain data (no React): SceneView hands it to the panel. Values use the scenes' number formats.

import { valueText } from './engine';
import { formatIterations, trayCase } from './tray/machine';
import type { SceneState } from './types';

export interface PanelRow {
  key: string;
  label: string;
  value: string;
  pill?: { text: string; tone: 'good' | 'bad' | 'warn' | 'neutral' };
  current?: boolean;
  /** Clicking the row loads this case (the tray). */
  loadCase?: number;
}

export interface Panel {
  title: string;
  context?: string;
  rows: PanelRow[];
  hint?: string;
}

const v = (s: SceneState, key: string) => (s[key] === null || s[key] === undefined ? '—' : valueText(s[key]));

/** "works" / "TLE" / "might fail or pass" → a pill. */
export function verdictPill(verdict: unknown): PanelRow['pill'] {
  if (typeof verdict !== 'string' || !verdict) return undefined;
  const tone = verdict === 'works' ? 'good' : verdict === 'TLE' ? 'bad' : 'warn';
  return { text: verdict, tone };
}

type PanelFn = (state: SceneState, params: Record<string, unknown>) => Panel;

export const PANELS: Record<string, PanelFn> = {
  'halving-rows': (s) => ({
    title: 'Halving',
    context: `N = ${v(s, 'n')}`,
    rows: [
      { key: 'value', label: String(s.var ?? 'i'), value: v(s, 'value') },
      { key: 'check', label: 'check', value: s.check ? String(s.check) : '—', pill: s.checkResult === true ? { text: 'yes', tone: 'good' } : s.checkResult === false ? { text: 'no', tone: 'bad' } : undefined },
      { key: 'halvings', label: 'halvings', value: v(s, 'halvings') },
    ],
  }),
  'grid-fill': (s) => ({
    title: 'Nested loop',
    context: `${v(s, 'rows')} × ${v(s, 'cols')}`,
    rows: [
      { key: 'i', label: 'i', value: v(s, 'i') },
      { key: 'j', label: 'j', value: v(s, 'j') },
      { key: 'filled', label: 'inner iterations', value: v(s, 'filled') },
    ],
  }),
  'call-stack': (s) => ({
    title: 'Call stack',
    rows: [
      { key: 'depth', label: 'depth', value: v(s, 'depth') },
      { key: 'top', label: 'top box', value: s.top ? String(s.top) : '—' },
    ],
  }),
  'loop-machine': (s) => ({
    title: 'Loop state',
    context: `N = ${v(s, 'n')}`,
    rows: [
      { key: 'var', label: String(s.var ?? 'i'), value: v(s, 'value') },
      { key: 'check', label: 'check', value: s.check ? String(s.check) : '—', pill: s.checkResult === true ? { text: 'yes', tone: 'good' } : s.checkResult === false ? { text: 'no', tone: 'bad' } : undefined },
      { key: 'rounds', label: 'iterations', value: v(s, 'rounds') },
    ],
  }),
  race: (s) => ({
    title: 'Iterations',
    context: `N = ${v(s, 'n')}`,
    rows: [0, 1, 2, 3]
      .filter((k) => `label:${k}` in s)
      .map((k) => ({ key: `lane${k}`, label: String(s[`label:${k}`]), value: v(s, `count:${k}`) })),
  }),
  machine: (s) => ({
    title: 'Iteration budget',
    context: s.n !== null && s.n !== undefined ? `N = ${v(s, 'n')}` : undefined,
    rows: [
      { key: 'speed', label: 'per second', value: `${v(s, 'perSecond')} iterations` },
      { key: 'per', label: '1 iteration', value: `${v(s, 'insPerIter')} instructions` },
      ...(s.label ? [{ key: 'case', label: String(s.label), value: `${v(s, 'iterations')} iterations`, pill: verdictPill(s.verdict), current: true }] : []),
      { key: 'time', label: 'time', value: `${v(s, 'seconds')} s` },
    ],
  }),
  'range-meter': (s) => ({
    title: 'Range',
    rows: [
      { key: 'int', label: 'int max', value: v(s, 'intMax') },
      { key: 'long', label: 'long long max', value: v(s, 'longMax') },
      { key: 'sum', label: 'sum', value: v(s, 'sum') },
      ...(s.type ? [{ key: 'type', label: 'in', value: s.type === 'long' ? 'long long' : String(s.type), pill: s.fits === 'fits' ? ({ text: 'fits', tone: 'good' } as const) : s.fits ? ({ text: String(s.fits), tone: 'bad' } as const) : undefined, current: true }] : []),
      { key: 'odo', label: 'int s', value: v(s, 'odometer') },
    ],
  }),
  memory: (s) => ({
    title: 'Memory',
    context: `N = ${v(s, 'n')}`,
    rows: [
      { key: 'input', label: 'input', value: `${v(s, 'input')} B` },
      { key: 'output', label: 'output', value: `${v(s, 'output')} B` },
      { key: 'aux', label: 'extra (aux)', value: `${v(s, 'aux')} B`, pill: s.auxBigO ? { text: String(s.auxBigO), tone: 'neutral' } : undefined, current: true },
      { key: 'total', label: 'total', value: `${v(s, 'total')} B` },
    ],
  }),
};

PANELS.tray = (s, p) => {
  const cases = (Array.isArray(p.cases) ? p.cases : []) as { label: string; expr: string }[];
  const n = typeof p.n === 'number' ? p.n : 0;
  return {
    title: 'Iteration budget',
    context: `N = ${formatIterations(n)}`,
    rows: cases.map((c, k) => {
      const r = trayCase(c, n);
      return { key: `case${k}`, label: c.label, value: r.iterations, pill: verdictPill(r.verdict), current: s.case === k, loadCase: k };
    }),
    hint: 'Tap a row to load it into the tray.',
  };
};

/** The narration lane's result card and figure tiles (docs/UI_V2.md section 3), for scenes with a verdict. */
export interface LaneResult {
  tone: 'good' | 'bad' | 'warn' | 'none';
  icon: string;
  verdict: string;
  small: string;
  tiles: { label: string; value: string }[];
}

export function laneResult(kind: string, s: SceneState, p: Record<string, unknown>): LaneResult | null {
  const verdict = s.verdict as string | null;
  const tone = verdict === 'works' ? 'good' : verdict === 'TLE' ? 'bad' : verdict ? 'warn' : 'none';
  const icon = verdict === 'works' ? '✓' : verdict === 'TLE' ? '!' : verdict ? '?' : '…';
  const limit = typeof p.limitSec === 'number' ? p.limitSec : 1;
  const text = verdict === 'TLE' ? 'TLE · Time Limit Exceeded' : verdict === 'works' ? 'Works' : verdict ? 'Might fail or pass' : 'Run it to see the verdict';
  const small = `judged against the ${valueText(limit)} s limit`;
  if (kind === 'tray') {
    if (s.label === null) return null;
    return { tone, icon, verdict: text, small, tiles: [{ label: 'ITERATIONS', value: String(s.iterations) }, { label: 'TIME', value: `${String(s.seconds)} s` }] };
  }
  if (kind === 'machine') {
    return { tone, icon, verdict: text, small: verdict ? small : `the time limit is ${valueText(limit)} s`, tiles: s.iterations === null ? [] : [{ label: 'ITERATIONS', value: v(s, 'iterations') }, { label: 'TIME', value: `${v(s, 'seconds')} s` }] };
  }
  return null;
}

export function scenePanel(kind: string, state: SceneState, params: Record<string, unknown>): Panel | null {
  const fn = PANELS[kind];
  return fn ? fn(state, params) : null;
}
