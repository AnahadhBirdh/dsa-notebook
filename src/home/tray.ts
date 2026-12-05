// The home tray's choices: the four algorithms of Class 6 step tle-try's scene, and three Ns.
import { learnStep } from '../lib/learn';
import type { TrayCase } from '../scenes/tray/machine';

export const TRAY_NS: { n: number; label: string }[] = [
  { n: 1000, label: '10³' },
  { n: 100000, label: '10⁵' },
  { n: 1000000, label: '10⁶' },
];

/** The tle-try scene's cases (the same four algorithms as the lesson). */
export function trayCases(): TrayCase[] {
  const params = learnStep('class-06', 'tle-try')?.scene?.params as { cases?: TrayCase[] } | undefined;
  return params?.cases ?? [];
}
