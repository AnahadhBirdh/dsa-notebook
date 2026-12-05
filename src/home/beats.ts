// What each showcase scene says and highlights at one beat: the bubble sentence (guide text), the
// Code view line (0-based in the shown code, or null) and the title-row suffix.
import { trayCase } from '../scenes/tray/machine';
import { traySentence } from '../scenes/tray/sentence';
import { TRAY_NS, trayCases } from './tray';

export interface BeatInfo {
  say: string;
  line: number | null;
  /** Added to the title row ("WILL IT FIT IN ONE SECOND? · WORKS"). */
  suffix?: string;
}

export interface TrayPick {
  algo: number;
  n: number;
}

/** The tray while auto-playing: N = 10⁵, the four algorithms 3 beats each. */
export const trayAt = (beat: number): TrayPick => ({ algo: Math.min(3, Math.floor(beat / 3)), n: 1 });

const VERDICT = { works: 'WORKS', TLE: 'TLE', maybe: 'MIGHT FAIL OR PASS' } as const;

export function trayBeat(pick: TrayPick): BeatInfo {
  const c = trayCases()[pick.algo];
  const N = TRAY_NS[pick.n];
  if (!c || !N) return { say: '', line: null };
  const r = trayCase(c, N.n);
  const v = r.verdict === 'works' ? VERDICT.works : r.verdict === 'TLE' ? VERDICT.TLE : VERDICT.maybe;
  return { say: traySentence(c.label, N.label, r), line: pick.algo + 1, suffix: v };
}

/** The tray's Code view: the four cases and their iterations at the chosen N (worked out, Extra). */
export function trayCodeLines(n: number): string[] {
  const N = TRAY_NS[n] ?? TRAY_NS[1];
  if (!N) return [];
  return [`// iterations when N = ${N.label}`, ...trayCases().map((c) => `${c.label.padEnd(12)} → ${trayCase(c, N.n).iterations}`), '// tray: 10⁸ iterations = 1 s'];
}

/** Scenes 2–5: the engine's sentence and code line at this beat. */
export function stageBeat(scene: { scene: { says: string[]; lines: (number | null)[] } | null }, beat: number): BeatInfo {
  return { say: scene.scene?.says[beat] ?? '', line: scene.scene?.lines[beat] ?? null };
}
