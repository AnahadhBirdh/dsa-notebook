// The counter tiles under a v2.4 scene (docs/UI_V2_4_ALL.md section 2): 0–3 small cards with a live
// count, and (only once the step's Guess first is answered) a formula or answer.
import { MathText } from '../../lesson/MathText';

export interface CounterTile {
  label: string;
  value: string;
  /** Mono line under the value: a formula, a check… */
  note?: string;
  tone?: 'good' | 'bad' | 'total';
}

export function CounterTiles({ tiles }: { tiles: CounterTile[] }) {
  return (
    <>
      {tiles.map((t) => (
        <div key={t.label} className={`v24-tile${t.tone ? ` is-${t.tone}` : ''}`}>
          <p className="v24-tile__label">{t.label}</p>
          <p className="v24-tile__row">
            <span className="v24-tile__value" data-overflow-ok="" title={t.value}>
              <MathText text={t.value} />
            </span>
            {t.note && (
              <span className="v24-tile__formula" data-overflow-ok="" title={t.note}>
                <MathText text={t.note} />
              </span>
            )}
          </p>
        </div>
      ))}
    </>
  );
}
