import type { CodeBlock as CodeBlockData } from '../../types/lesson';

/** A code block from the notes (later classes). Shown exactly as written in the lesson file. */
export function CodeBlock({ code }: { code: CodeBlockData }) {
  return (
    <figure className="code-block">
      <figcaption className="code-block__head">
        <span>{code.language}</span>
        {code.source && <span className="code-block__source">{code.source}</span>}
      </figcaption>
      <pre>
        <code>{code.content}</code>
      </pre>
    </figure>
  );
}
