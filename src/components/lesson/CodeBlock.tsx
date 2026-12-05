import { useEffect, useMemo, useRef, useState } from 'react';
import type { CodeBlock as CodeBlockData } from '../../types/lesson';
import { isLineActive, type CodeLine } from '../../lib/codeHighlight';
import { scrollWithin } from '../../lib/scrollWithin';
import { tokenizeCode } from './codeTokens';
import { Link } from 'react-router';

interface CodeBlockProps {
  code: CodeBlockData;
  /** 1-based line to highlight (e.g. the line an animated diagram is "running"). */
  highlightLine?: CodeLine;
  /**
   * Phones, beside the animation: show only the highlighted line with 2 lines above and below,
   * and a "Show full code" toggle (the toggle and the short window exist only on small screens).
   */
  collapsible?: boolean;
  /** The step's animation is playing: a pulsing green "running" dot in the tab bar. */
  running?: boolean;
  /** "Open in Playground →" footer link (only for code the playground runs). */
  playgroundPath?: string | null;
}

/** Code from the notes, exactly as written, with line numbers and simple colouring (UI v2: the editor look). */
export function CodeBlock({ code, highlightLine, collapsible = false, running = false, playgroundPath = null }: CodeBlockProps) {
  const lines = useMemo(() => tokenizeCode(code.content), [code.content]);
  const pre = useRef<HTMLPreElement>(null);
  const [full, setFull] = useState(false);
  const compact = collapsible && !full;

  // The highlighted line moved: scroll this code panel (never the page) so it is visible.
  const key = JSON.stringify(highlightLine ?? null);
  // the first position (a long program opened at a line far down) is a jump, later moves glide
  const placed = useRef(false);
  useEffect(() => {
    const box = pre.current;
    const active = box?.querySelector<HTMLElement>('.code-line.is-active');
    // the phone's 5-line window keeps the line in the middle (2 lines above, 2 below)
    const small = compact && window.matchMedia?.('(max-width: 767px)').matches === true;
    if (box && active) {
      scrollWithin(active, box, small, !placed.current);
      placed.current = true;
    }
  }, [key, compact]);
  // …and again when the panel's size settles (a long program: on first load the panel may not be
  // scrollable yet when the first line lights up)
  useEffect(() => {
    const box = pre.current;
    if (!box || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      const active = box.querySelector<HTMLElement>('.code-line.is-active');
      const small = compact && window.matchMedia?.('(max-width: 767px)').matches === true;
      if (active) scrollWithin(active, box, small, true);
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [compact]);

  return (
    <figure className={`code-block${compact ? ' is-compact' : ''}`}>
      <figcaption className="code-block__head">
        <span className="code-block__tab">{code.language}</span>
        {code.source && <span className="code-block__source">{code.source}</span>}
        {running && <span className="code-block__running">running</span>}
      </figcaption>
      {/* Focusable: a long line can scroll sideways, and keyboard users must be able to scroll it. */}
      <pre ref={pre} tabIndex={0} aria-label={`Code (${code.language})`}>
        <code>
          {lines.map((tokens, i) => {
            const active = isLineActive(highlightLine, i + 1);
            return (
              <span key={i} className={`code-line${active ? ' is-active' : ''}`}>
                <span className="code-line__num" aria-hidden="true">
                  {i + 1}
                </span>
                <span className="code-line__text">
                  {tokens.map((token, k) =>
                    token.kind === 'plain' ? (
                      token.text
                    ) : (
                      <span key={k} className={`tok tok--${token.kind}`}>
                        {token.text}
                      </span>
                    ),
                  )}
                  {active && <span className="sr-only"> (current line)</span>}
                </span>
                {'\n'}
              </span>
            );
          })}
        </code>
      </pre>
      {collapsible && lines.length > 5 && (
        <button type="button" className="code-block__toggle" aria-expanded={full} onClick={() => setFull((f) => !f)}>
          {full ? 'Show less code' : `Show full code (${lines.length} lines)`}
        </button>
      )}
      {playgroundPath && (
        <Link to={playgroundPath} className="code-block__foot">
          Open in Playground →
        </Link>
      )}
    </figure>
  );
}
