// A bar and an axis on the log scale of src/lib/logScale.ts. The bar and the axis share the
// same width, so a bar ending under "1 year" really means about a year.

import { motion } from 'motion/react';
import { AXIS_MARKS, logPosition, type LogDomain } from '../../lib/logScale';

interface LogBarProps {
  seconds: number;
  domain: LogDomain;
  /** false = bar not grown yet (0 width). */
  grown: boolean;
  delay?: number;
  instant?: boolean;
  tone?: 'slow' | 'fast';
}

export function LogBar({ seconds, domain, grown, delay = 0, instant = false, tone = 'slow' }: LogBarProps) {
  // At least a sliver, so even a value at the left edge is visible.
  const percent = Math.max(1.5, logPosition(seconds, domain) * 100);
  return (
    <div className="log-bar" aria-hidden="true">
      <motion.div
        className={`log-bar__fill is-${tone}`}
        initial={false}
        animate={{ width: grown ? `${percent}%` : '0%' }}
        transition={instant ? { duration: 0 } : { duration: 0.55, delay, ease: 'easeOut' }}
      />
    </div>
  );
}

export function LogAxis({ domain }: { domain: LogDomain }) {
  return (
    <div className="log-axis" aria-hidden="true">
      <div className="log-axis__line" />
      {AXIS_MARKS.map((mark, i) => {
        const left = logPosition(mark.seconds, domain) * 100;
        const edge = left < 4 ? ' is-start' : left > 90 ? ' is-end' : '';
        return (
          <span
            key={mark.label}
            className={`log-axis__mark${edge}${i % 2 === 1 ? ' is-odd' : ''}`}
            style={{ left: `${left}%` }}
          >
            <span className="log-axis__tick" />
            <span className="log-axis__label">{mark.label}</span>
          </span>
        );
      })}
      <span className="log-axis__note">log scale: each step is 10× longer</span>
    </div>
  );
}
