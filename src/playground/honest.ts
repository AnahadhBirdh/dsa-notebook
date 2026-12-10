// Honest answers in the Playground: when the drawing or the complexity can't be sure, say why in
// words a student can act on, instead of showing a guess.
import type { AnalysisInfo } from './protocol';

/**
 * Why there is no Time / Space answer, in words a student can act on. The usual case: the student's
 * own run works, but growing the size (to 10, 100, 1000) breaks the code, because the real size is
 * fixed in it (`#define N 4`, an array of 4): then nothing grows, and that is the honest answer.
 */
export function whyUnknown(analysis: Pick<AnalysisInfo, 'time' | 'focus' | 'entry'>, source: string): string {
  const detail = analysis.time.detail ?? '';
  const fn = analysis.focus ?? analysis.entry;
  const define = /^\s*#\s*define\s+([A-Za-z_]\w*)\s+(\S+)/m.exec(source);
  if (define) return `No growth answer: the size is fixed in the code (\`#define ${define[1]} ${define[2]}\`), so nothing grows with an input. To compare, change ${define[1]} and run again.`;
  if (fn && /out of range|never declared|stopped|stops|error/i.test(detail))
    return `No growth answer: when the checker runs \`${fn}\` with bigger sizes (10, 100, 1000), the code stops (${detail}).`;
  return `No growth answer for this code${detail ? `: ${detail}` : '.'}`;
}
