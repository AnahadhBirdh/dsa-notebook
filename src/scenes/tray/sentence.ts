import type { trayCase } from './machine';

/** The one sentence under the tray (guide text: plain words for what the numbers mean). */
export function traySentence(label: string, nLabel: string, r: NonNullable<ReturnType<typeof trayCase>>): string {
  const head = `${label} with N = ${nLabel} does about ${r.iterations} iterations: `;
  if (r.verdict === 'TLE') return `${head}the tray overflows ${r.trays} times, so the judge stops it. Time Limit Exceeded.`;
  if (r.verdict === 'works') return `${head}that fits in the tray, so it finishes in time.`;
  return `${head}close to the limit, so it might fail or pass.`;
}

