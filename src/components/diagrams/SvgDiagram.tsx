import { useId, type ReactNode } from 'react';

interface SvgDiagramProps {
  width: number;
  height: number;
  /** Text description of the whole diagram, read by screen readers. */
  label: string;
  children: ReactNode;
}

/**
 * Wrapper for every SVG diagram: draws in its own coordinate system (viewBox) and scales to
 * the panel width, keeping its proportions. Screen readers get `label` instead of the shapes.
 */
export function SvgDiagram({ width, height, label, children }: SvgDiagramProps) {
  const titleId = useId();
  return (
    <svg
      className="diagram-svg"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-labelledby={titleId}
      preserveAspectRatio="xMidYMid meet"
    >
      <title id={titleId}>{label}</title>
      {children}
    </svg>
  );
}
