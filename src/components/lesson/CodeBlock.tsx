import { useMemo } from 'react';
import type { CodeBlock as CodeBlockData } from '../../types/lesson';
import { isLineActive, type CodeLine } from '../../lib/codeHighlight';
import { tokenizeCode } from './codeTokens';

interface CodeBlockProps {
  code: CodeBlockData;
  /** 1-based line to highlight (e.g. the line an animated diagram is "running"). */
  highlightLine?: CodeLine;
}

/** Code from the notes, exactly as written, with line numbers and simple colouring. */
export function CodeBlock({ code, highlightLine }: CodeBlockProps) {
  const lines = useMemo(() => tokenizeCode(code.content), [code.content]);

  return (
    <figure className="code-block">
      <figcaption className="code-block__head">
        <span>{code.language}</span>
        {code.source && <span className="code-block__source">{code.source}</span>}
      </figcaption>
      {/* Focusable: a long line can scroll sideways, and keyboard users must be able to scroll it. */}
      <pre tabIndex={0} aria-label={`Code (${code.language})`}>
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
    </figure>
  );
}
