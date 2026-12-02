// Predicted running time with the course's rule of thumb (Class 1): 10^8 iterations ≈ 1 second.
import { evalCx, vars, type Cx } from './cx';

export const ITERATIONS_PER_SECOND = 1e8;
export const PREDICT_AT = [
  { label: '10^5', n: 1e5 },
  { label: '10^9', n: 1e9 },
  { label: '10^18', n: 1e18 },
];

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds > 1e20) return 'far longer than the age of the universe';
  if (seconds < 0.001) return 'less than a millisecond';
  if (seconds < 1) return `about ${Math.round(seconds * 1000)} ms`;
  if (seconds < 60) return `about ${Math.round(seconds)} sec`;
  if (seconds < 3600) return `about ${Math.round(seconds / 60)} min`;
  if (seconds < 86400) return `about ${Math.round(seconds / 3600)} hours`;
  const days = seconds / 86400;
  if (days < 365) return `about ${Math.round(days)} days`;
  const years = days / 365;
  if (years < 1e6) return `about ${Math.round(years).toLocaleString('en-US')} years`;
  return `about 10^${Math.round(Math.log10(years))} years`;
}

export interface Prediction {
  label: string;
  seconds: number;
  text: string;
}

/**
 * Time at N = 10^5, 10^9, 10^18 for a one-letter complexity, with work ≈ constant × f(N).
 * Empty when the formula has several letters (N and M).
 */
export function predictTimes(cx: Cx, constant = 1): Prediction[] {
  const letters = [...new Set(cx.flatMap(vars))];
  if (letters.length > 1) return [];
  const v = letters[0] ?? 'N';
  const c = Number.isFinite(constant) && constant > 0 ? constant : 1;
  return PREDICT_AT.map(({ label, n }) => {
    const seconds = (c * evalCx(cx, { [v]: n })) / ITERATIONS_PER_SECOND;
    return { label, seconds, text: formatDuration(seconds) };
  });
}
