import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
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
  /** UI v2.5 side column: no tab bar (the card has its own header), lines wrap with a hanging
   * indent instead of scrolling sideways. */
  wrap?: boolean;
}

type Tokens = ReturnType<typeof tokenizeCode>[number];

/** How many columns of leading white space a line has (a tab counts 4). */
function leadingWidth(tokens: Tokens): number {
  let w = 0;
  for (const t of tokens) {
    for (const ch of t.text) {
      if (ch === ' ') w += 1;
      else if (ch === '\t') w += 4;
      else return w;
    }
  }
  return 0;
}

/** The line without its leading white space. */
function dropLeading(tokens: Tokens): Tokens {
  const out: Tokens = [];
  let started = false;
  for (const t of tokens) {
    if (started) out.push(t);
    else {
      const text = t.text.replace(/^[ \t]+/, '');
      if (text !== '') {
        started = true;
        out.push({ ...t, text });
      }
    }
  }
  return out;
}

/** Code from the notes, exactly as written, with line numbers and simple colouring (UI v2: the editor look). */
export function CodeBlock({ code, highlightLine, collapsible = false, running = false, playgroundPath = null, wrap = false }: CodeBlockProps) {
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
    <figure className={`code-block${compact ? ' is-compact' : ''}${wrap ? ' is-wrap' : ''}`}>
      <figcaption className={wrap ? 'sr-only' : 'code-block__head'}>
        <span className="code-block__tab">{code.language}</span>
        {code.source && <span className="code-block__source">{code.source}</span>}
        {running && <span className="code-block__running">running</span>}
      </figcaption>
      {/* Focusable: a long line can scroll sideways, and keyboard users must be able to scroll it. */}
      <pre ref={pre} tabIndex={0} aria-label={`Code (${code.language})`}>
        <code>
          {lines.map((tokens, i) => {
            const active = isLineActive(highlightLine, i + 1);
            // wrap: the leading spaces become a padding, so a wrapped line keeps its indent
            const lead = wrap ? leadingWidth(tokens) : 0;
            const shown = wrap && lead > 0 ? dropLeading(tokens) : tokens;
            return (
              <span key={i} className={`code-line${active ? ' is-active' : ''}`} style={wrap ? ({ '--indent': `${lead}ch` } as CSSProperties) : undefined}>
                <span className="code-line__num" aria-hidden="true">
                  {i + 1}
                </span>
                <span className="code-line__text">
                  {shown.map((token, k) =>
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
