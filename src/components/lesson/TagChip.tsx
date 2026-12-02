/** Small label above the step title, e.g. "PROOF". Shows the tag text exactly as in the lesson file. */
export function TagChip({ tag }: { tag: string }) {
  return <span className="tag-chip">{tag}</span>;
}
