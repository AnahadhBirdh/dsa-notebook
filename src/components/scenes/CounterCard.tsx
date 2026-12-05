// The small counter card at the top right of a 520-wide scene: label, big number, small check.
export function CounterCard({ label, value, small, bad = false }: { label: string; value: string; small?: string; bad?: boolean }) {
  return (
    <g className="ctr-card" data-anchor="counter">
      <rect x={398} y={16} width={108} height={62} rx={13} className="ctr-card__box" />
      <text x={412} y={34} className="ctr-card__label">
        {label}
      </text>
      <text x={412} y={64} className="ctr-card__value">
        {value}
      </text>
      {small && (
        <text x={496} y={63} textAnchor="end" className={`ctr-card__small${bad ? ' is-bad' : ''}`}>
          {small}
        </text>
      )}
    </g>
  );
}
