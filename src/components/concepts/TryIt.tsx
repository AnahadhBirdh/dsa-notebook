// "Try it" on every theory page (docs/PAGES_V2_5.md section 3): one small hands-on widget per page,
// using the app's own rules and scenes (the 1-second tray for TLE, the memory rows for space). All
// numbers are computed here from the reader's choices. Added content, like the theory pages.
import { useState, type ReactNode } from 'react';
import { iterationsText, secondsText, verdictOf } from '../../lib/space';
import { evaluate, formatNumber } from '../../lib/mathExpr';
import { IsoTray } from '../scenes/IsoTray';
import { MathText } from '../lesson/MathText';

function Btn({ onClick, children, disabled = false, label }: { onClick: () => void; children: ReactNode; disabled?: boolean; label?: string }) {
  return (
    <button type="button" className="tryit__btn" onClick={onClick} disabled={disabled} aria-label={label}>
      {children}
    </button>
  );
}

/** Iterations: drag the ends of the loop (a− a+ b− b+), the cells a … b light up, b − a + 1. */
function IterationTry() {
  const [a, setA] = useState(3);
  const [b, setB] = useState(10);
  return (
    <div className="tryit">
      <div className="tryit__row">
        <code className="tryit__code">
          for(int i= <strong>{a}</strong> ; i&lt;= <strong>{b}</strong> ; i++)
        </code>
        <span className="tryit__gap" />
        <Btn onClick={() => setA((x) => Math.max(1, x - 1))} disabled={a <= 1} label="a minus 1">
          a−
        </Btn>
        <Btn onClick={() => setA((x) => Math.min(b, x + 1))} disabled={a >= b} label="a plus 1">
          a+
        </Btn>
        <Btn onClick={() => setB((x) => Math.max(a, x - 1))} disabled={b <= a} label="b minus 1">
          b−
        </Btn>
        <Btn onClick={() => setB((x) => Math.min(12, x + 1))} disabled={b >= 12} label="b plus 1">
          b+
        </Btn>
      </div>
      <div className="tryit__cells" aria-label={`i takes the values ${a} to ${b}`}>
        {Array.from({ length: 12 }, (_, k) => (
          <span key={k} className={`tryit__cell${k + 1 >= a && k + 1 <= b ? ' is-on' : ''}`}>
            {k + 1}
          </span>
        ))}
      </div>
      <p className="tryit__result" aria-live="polite">
        Iterations = b − a + 1 = {b} − {a} + 1 = <strong>{b - a + 1}</strong>
      </p>
    </div>
  );
}

const POWERS = [1, 3, 5, 7, 9];

/** O(1): a fixed loop stays 4 rounds however big N gets; a loop up to N grows with it. */
function ConstantTry() {
  const [p, setP] = useState(3);
  const n = 10 ** p;
  return (
    <div className="tryit">
      <div className="tryit__row">
        <span>N =</span>
        {POWERS.map((x) => (
          <Btn key={x} onClick={() => setP(x)} label={`N = 10 to the power ${x}`}>
            <span className={x === p ? 'tryit__on' : undefined}>
              <MathText text={`10^${x}`} />
            </span>
          </Btn>
        ))}
      </div>
      <p className="tryit__line">
        <code>for(i=0; i&lt;4; i++)</code> → <strong>4</strong> iterations (the same for every N: O(1))
      </p>
      <p className="tryit__line">
        <code>for(i=0; i&lt;N; i++)</code> → <strong>
          <MathText text={iterationsText(n)} />
        </strong>{' '}
        iterations (grows with N: O(N))
      </p>
    </div>
  );
}

/** Constraints: the largest sum of N values up to 10⁹, and whether int can hold it. */
function ConstraintsTry() {
  const [p, setP] = useState(5);
  const n = 10 ** p;
  const max = n * 1e9;
  const fitsInt = max <= 2147483647;
  return (
    <div className="tryit">
      <div className="tryit__row">
        <span>1 ≤ N ≤</span>
        {[1, 3, 5, 7].map((x) => (
          <Btn key={x} onClick={() => setP(x)} label={`N up to 10 to the power ${x}`}>
            <span className={x === p ? 'tryit__on' : undefined}>
              <MathText text={`10^${x}`} />
            </span>
          </Btn>
        ))}
        <span className="tryit__muted">· each value ≤ 10⁹</span>
      </div>
      <p className="tryit__line">
        Largest sum = N × 10⁹ = <strong>
          <MathText text={iterationsText(max)} />
        </strong>
      </p>
      <p className={`tryit__verdict${fitsInt ? ' is-good' : ' is-bad'}`} aria-live="polite">
        {fitsInt ? 'int (up to about 2 × 10⁹) can hold it.' : 'Too big for int (about 2 × 10⁹): use long long.'}
      </p>
    </div>
  );
}

const CX = [
  { label: 'O(N)', expr: 'N' },
  { label: 'O(N log N)', expr: 'N*log2(N)' },
  { label: 'O(N²)', expr: 'N^2' },
];

/** 10⁸ per second: pick N and an algorithm; the 1-second tray fills, with the verdict. */
function TleTry() {
  const [p, setP] = useState(5);
  const [c, setC] = useState(2);
  const n = 10 ** p;
  const cx = CX[c] ?? CX[0];
  const it = evaluate(cx?.expr ?? 'N', n);
  const verdict = verdictOf(it);
  return (
    <div className="tryit">
      <div className="tryit__row">
        <span>N =</span>
        {[3, 4, 5, 6].map((x) => (
          <Btn key={x} onClick={() => setP(x)} label={`N = 10 to the power ${x}`}>
            <span className={x === p ? 'tryit__on' : undefined}>
              <MathText text={`10^${x}`} />
            </span>
          </Btn>
        ))}
        <span className="tryit__gap" />
        {CX.map((x, k) => (
          <Btn key={x.label} onClick={() => setC(k)}>
            <span className={k === c ? 'tryit__on' : undefined}>
              <MathText text={x.label} />
            </span>
          </Btn>
        ))}
      </div>
      <div className="tryit__scene">
        <IsoTray iterations={it} label={`${cx?.label ?? ''} with N = ${iterationsText(n)}: ${iterationsText(it)} iterations, ${verdict}`} className="is-compact" />
      </div>
      <p className={`tryit__verdict${verdict === 'TLE' ? ' is-bad' : verdict === 'works' ? ' is-good' : ''}`} aria-live="polite">
        <MathText text={`${iterationsText(it)} iterations ≈ ${secondsText(it)} s → ${verdict}`} />
      </p>
    </div>
  );
}

/** Space: the bytes of int x, int ar[N] and long d[N][N] (1 cube = 4 B), and the Big O. */
function SpaceTry() {
  const [n, setN] = useState(4);
  const items = [
    { decl: 'int x;', bytes: '4', kind: 'blue' },
    { decl: 'int ar[N];', bytes: '4*N', kind: 'blue' },
    { decl: 'long d[N][N];', bytes: '8*N^2', kind: 'blue' },
  ];
  const total = items.reduce((t, x) => t + evaluate(x.bytes, n), 0);
  return (
    <div className="tryit">
      <div className="tryit__row">
        <span>N =</span>
        {[2, 4, 6].map((x) => (
          <Btn key={x} onClick={() => setN(x)}>
            <span className={x === n ? 'tryit__on' : undefined}>{x}</span>
          </Btn>
        ))}
      </div>
      <div className="srows tryit__rows">
        {items.map((it) => {
          const cells = Math.max(1, Math.round(evaluate(it.bytes, n) / 4));
          return (
            <div key={it.decl} className={`srow is-${it.kind}`}>
              <code className="srow__decl">{it.decl}</code>
              <span className="srow__cubes" aria-hidden="true">
                {Array.from({ length: Math.min(cells, 40) }, (_, c) => (
                  <span key={c} className="srow__cube" />
                ))}
                {cells > 40 && <span className="srow__more">…</span>}
              </span>
              <span className="srow__bytes">{formatNumber(evaluate(it.bytes, n))} B</span>
            </div>
          );
        })}
      </div>
      <p className="tryit__result" aria-live="polite">
        Auxiliary = 8N² + 4N + 4 = <strong>{formatNumber(total)} B</strong> → keep the highest order term → O(N²)
      </p>
    </div>
  );
}

const WIDGETS: Record<string, { title: string; body: () => ReactNode }> = {
  iteration: { title: 'Try it: drag the ends of the loop', body: () => <IterationTry /> },
  'constant-time': { title: 'Try it: make N bigger', body: () => <ConstantTry /> },
  constraints: { title: 'Try it: how big can the answer get?', body: () => <ConstraintsTry /> },
  'instructions-and-tle': { title: 'Try it: will it fit in 1 second?', body: () => <TleTry /> },
  'space-complexity': { title: 'Try it: count the bytes', body: () => <SpaceTry /> },
};

/** The page's Try it widget (null: none written for it yet). */
export function TryIt({ id }: { id: string }) {
  const w = WIDGETS[id];
  if (!w) return null;
  return (
    <section className="th2-section" aria-labelledby="th2-try">
      <h2 id="th2-try" className="th2-h2">
        {w.title}
      </h2>
      {w.body()}
    </section>
  );
}



