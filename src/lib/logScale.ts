// Log-scale maths for time bars (time-compare, algo-race).
//
// Times in these lessons go from seconds to centuries (10 sec vs 10^10 sec = 317 years). On a
// normal (linear) scale the 10-sec bar would be 1 billionth of the other one: invisible. So bars
// are placed on a LOG scale: each power of ten gets the same width.
//
//   position(s) = (log10(s) − lo) / (hi − lo)        (0 = left edge, 1 = right edge)
//
// where lo and hi are whole powers of ten: lo ≤ the smallest value (and ≤ 1 sec), hi ≥ the
// largest value (and ≥ 100 years), so the fixed axis marks always fit.
// Example: 10 sec and 10^10 sec → lo = 0 (1 sec), hi = 10 → 10 sec at 10%, 10^10 sec at 100%.

export const SECONDS = {
  minute: 60,
  hour: 3_600,
  day: 86_400,
  year: 31_557_600, // 365.25 days
} as const;

export interface AxisMark {
  label: string;
  seconds: number;
}

/** The fixed marks of every time axis (docs/LESSON_FORMAT.md, time-compare). */
export const AXIS_MARKS: readonly AxisMark[] = [
  { label: '1 sec', seconds: 1 },
  { label: '1 min', seconds: SECONDS.minute },
  { label: '1 hour', seconds: SECONDS.hour },
  { label: '1 day', seconds: SECONDS.day },
  { label: '1 year', seconds: SECONDS.year },
  { label: '100 years', seconds: 100 * SECONDS.year },
];

export interface LogDomain {
  /** log10 of the left edge. */
  lo: number;
  /** log10 of the right edge. */
  hi: number;
}

export function logDomain(values: readonly number[]): LogDomain {
  const positive = values.filter((v) => v > 0);
  const smallest = Math.min(1, ...positive);
  const largest = Math.max(100 * SECONDS.year, ...positive);
  return { lo: Math.floor(Math.log10(smallest)), hi: Math.ceil(Math.log10(largest)) };
}

/** Where `seconds` falls between the left (0) and right (1) edge. */
export function logPosition(seconds: number, domain: LogDomain): number {
  if (seconds <= 0) return 0;
  const t = (Math.log10(seconds) - domain.lo) / (domain.hi - domain.lo);
  return Math.min(1, Math.max(0, t));
}

/** A readable time: "10 sec", "2.8 hours", "317 years". */
export function formatDuration(seconds: number): string {
  const round = (v: number) => (v >= 100 ? Math.round(v).toLocaleString('en') : String(Number(v.toPrecision(2))));
  if (seconds < 1) return `${round(seconds * 1000)} ms`;
  if (seconds < SECONDS.minute) return `${round(seconds)} sec`;
  if (seconds < SECONDS.hour) return `${round(seconds / SECONDS.minute)} min`;
  if (seconds < SECONDS.day) return `${round(seconds / SECONDS.hour)} hours`;
  if (seconds < SECONDS.year) return `${round(seconds / SECONDS.day)} days`;
  return `${round(seconds / SECONDS.year)} years`;
}
