// Renders an assistant answer from the safe Markdown tree (src/lib/markdown.ts). Everything is
// rendered as React text: no HTML from the answer is ever interpreted. Code blocks use the app's
// C++ colouring; "(Class X · step Y)" becomes a link only if the server confirmed that step exists.

import { Fragment, useMemo, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { AnswerLink } from '../../lib/assistantContext';
import { parseMarkdown, type Inline } from '../../lib/markdown';
import { stepPath } from '../../lib/steps';
import { tokenizeCode } from '../lesson/codeTokens';

interface ChatMarkdownProps {
  text: string;
  links: readonly AnswerLink[];
  /** Query string kept on links (e.g. "?review=1"). */
  search: string;
  onNavigate: () => void;
}

export function ChatMarkdown({ text, links, search, onNavigate }: ChatMarkdownProps) {
  const blocks = useMemo(() => parseMarkdown(text), [text]);

  const inline = (items: readonly Inline[]): ReactNode =>
    items.map((item, k) => {
      switch (item.kind) {
        case 'text':
          return <Fragment key={k}>{item.text}</Fragment>;
        case 'code':
          return <code key={k}>{item.text}</code>;
        case 'bold':
          return <strong key={k}>{inline(item.children)}</strong>;
        case 'italic':
          return <em key={k}>{inline(item.children)}</em>;
        case 'ref': {
          const link = links.find((l) => l.label === `Class ${item.classNumber} · step ${item.stepNumber}`);
          if (!link) return <Fragment key={k}>{item.text}</Fragment>;
          return (
            <Fragment key={k}>
              (
              <Link to={stepPath(link.lessonId, link.stepNumber, search)} onClick={onNavigate}>
                {link.label}
              </Link>
              )
            </Fragment>
          );
        }
      }
    });

  return (
    <div className="chat-md">
      {blocks.map((block, i) => {
        switch (block.kind) {
          case 'paragraph':
            return <p key={i}>{inline(block.inlines)}</p>;
          case 'heading':
            return (
              <p key={i} className="chat-md__heading">
                <strong>{inline(block.inlines)}</strong>
              </p>
            );
          case 'list': {
            const Tag = block.ordered ? 'ol' : 'ul';
            return (
              <Tag key={i}>
                {block.items.map((item, j) => {
                  // "- [ ] task" / "- [x] done": a checkbox (shown, not clickable)
                  const first = item[0];
                  const box = first?.kind === 'text' ? /^\[( |x|X)\]\s+/.exec(first.text) : null;
                  if (!box || first?.kind !== 'text') return <li key={j}>{inline(item)}</li>;
                  const done = box[1] !== ' ';
                  const rest = [{ ...first, text: first.text.slice(box[0].length) }, ...item.slice(1)];
                  return (
                    <li key={j} className="md-task">
                      <span className="md-task__box" aria-hidden="true">
                        {done ? '☑' : '☐'}
                      </span>
                      <span className="sr-only">{done ? 'Done: ' : 'To do: '}</span>
                      {inline(rest)}
                    </li>
                  );
                })}
              </Tag>
            );
          }
          case 'code':
            return <ChatCode key={i} content={block.content} />;
        }
      })}
    </div>
  );
}

/** A code block with the app's C++ colouring (answers and quoted code). */
export function ChatCode({ content }: { content: string }) {
  const lines = useMemo(() => tokenizeCode(content), [content]);
  return (
    <pre className="chat-code" tabIndex={0} aria-label="Code">
      <code>
        {lines.map((tokens, i) => (
          <Fragment key={i}>
            {tokens.map((token, k) =>
              token.kind === 'plain' ? (
                <Fragment key={k}>{token.text}</Fragment>
              ) : (
                <span key={k} className={`tok tok--${token.kind}`}>
                  {token.text}
                </span>
              ),
            )}
            {i < lines.length - 1 && '\n'}
          </Fragment>
        ))}
      </code>
    </pre>
  );
}
