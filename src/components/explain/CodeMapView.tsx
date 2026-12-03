// "Explain my code": the code map (docs/EXPLAIN_MY_CODE.md "Code map"): the code with a coloured
// bracket beside each top-level part, and one card per part (nested loops and ifs inside their
// parent's card). Tapping a card jumps the animation to the first frame of that part.

import { useMemo } from 'react';
import type { CodePart } from '../../lib/explain/codeMap';
import { tokenizeCode } from '../lesson/codeTokens';
import { GuideText } from '../guide/GuideText';

interface Props {
  code: string;
  parts: readonly CodePart[];
  /** First frame of each part (no entry: that part never ran). */
  partFrame?: Record<string, number>;
  onJump?: (frame: number) => void;
}

const COLORS = 4;

export function CodeMapView({ code, parts, partFrame, onJump }: Props) {
  const lines = useMemo(() => tokenizeCode(code), [code]);
  const colorOf = (n: number) => parts.findIndex((p) => n >= p.from && n <= p.to);
  return (
    <section className="ex-map" aria-labelledby="ex-map-title">
      <h2 id="ex-map-title" className="ex-h2">
        Code map
      </h2>
      <div className="ex-map__body">
        <pre className="ex-map__code" tabIndex={0} aria-label="Your code with its parts marked">
          <code>
            {lines.map((tokens, k) => {
              const c = colorOf(k + 1);
              const part = parts[c];
              const edge = part ? (k + 1 === part.from ? ' is-start' : '') + (k + 1 === part.to ? ' is-end' : '') : '';
              return (
                <span key={k} className={`ex-map__line${c >= 0 ? ` is-part c${c % COLORS}${edge}` : ''}`}>
                  <span className="code-line__num" aria-hidden="true">
                    {k + 1}
                  </span>
                  <span className="ex-map__text">
                    {tokens.map((t, j) =>
                      t.kind === 'plain' ? (
                        t.text
                      ) : (
                        <span key={j} className={`tok tok--${t.kind}`}>
                          {t.text}
                        </span>
                      ),
                    )}
                  </span>
                  {'\n'}
                </span>
              );
            })}
          </code>
        </pre>
        <ol className="ex-map__cards">
          {parts.map((p, k) => (
            <li key={p.id}>
              <Card part={p} color={k % COLORS} partFrame={partFrame} onJump={onJump} />
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Card({ part, color, partFrame, onJump }: { part: CodePart; color: number | null; partFrame?: Record<string, number>; onJump?: (frame: number) => void }) {
  const frame = partFrame?.[part.id];
  const canJump = onJump !== undefined && frame !== undefined;
  const body = (
    <>
      <span className="ex-card__title">{part.title}</span>
      <span className="ex-card__text">
        <GuideText text={part.text} />
      </span>
      {onJump && <span className="ex-card__jump">{canJump ? 'Watch this part ▶' : 'This part did not run'}</span>}
    </>
  );
  return (
    <div className={`ex-card${color !== null ? ` c${color}` : ' is-inner'}`}>
      {canJump ? (
        <button type="button" className="ex-card__btn" onClick={() => onJump(frame)}>
          {body}
        </button>
      ) : (
        <div className="ex-card__btn is-static">{body}</div>
      )}
      {part.children.length > 0 && (
        <ol className="ex-card__inner">
          {part.children.map((c) => (
            <li key={c.id}>
              <Card part={c} color={null} partFrame={partFrame} onJump={onJump} />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
