import type { Diagram } from '../../types/lesson';

/**
 * A visible box naming the diagram type. Used until a diagram type has its own component
 * (and, later, for diagram types the app does not know). Never draws made-up content.
 */
export function DiagramPlaceholder({ diagram }: { diagram: Diagram }) {
  const typeName = diagram.type === 'unsupported' ? diagram.originalType : diagram.type;
  const unknown = diagram.type === 'unsupported';

  return (
    <div className="diagram-placeholder" role="img" aria-label={`Diagram: ${typeName} (not drawn yet)`}>
      <code className="diagram-placeholder__type">{typeName}</code>
      <span className="diagram-placeholder__hint">
        {unknown ? 'Unknown diagram type' : 'Diagram not drawn yet'}
      </span>
    </div>
  );
}
