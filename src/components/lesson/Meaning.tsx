import { useMeaning } from '../../lib/glossary';

/** "the input size" under a variable's name, from the section's glossary (nothing when unknown). */
export function Meaning({ name }: { name: string }) {
  const meaning = useMeaning(name);
  if (!meaning) return null;
  // the first clause fits a tile ("the input size"); the whole sentence is the tooltip
  const short = meaning.split(/(?<=\S)[.;:](?:\s|$)|\s[—–]\s|\s\(/)[0]!.trim();
  return <span className="vt-tile__meaning" title={meaning}>{short}</span>;
}
