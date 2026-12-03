// "Explain my code", part 4: the one-sentence summary at the top (docs/EXPLAIN_MY_CODE.md
// "Summary line"), built only from the code map and the analyzer's verdict.

import { flattenParts, type CodeMap } from './codeMap';

export interface SummaryVerdict {
  /** "O(√N)" (without ✓ or "worst case"), or null when the analyzer couldn't tell. */
  time: string | null;
  space: string | null;
  /** The run was stopped as an infinite loop. */
  infinite: boolean;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function buildSummary(map: CodeMap, verdict: SummaryVerdict): string {
  const bits: string[] = [];
  if (map.recursive) bits.push('calls itself (recursion)');
  if (map.loopCount === 0 && !map.recursive) bits.push('has no loops');
  if (map.loopCount > 0) {
    const loops = plural(map.loopCount, 'loop');
    const first = flattenParts(map.parts).find((p) => p.kind === 'loop');
    const how = first ? ` (${first.text.replace(/^Lines? [\d-]+: (do-while )?loop,? ?/, '').trim() || 'see the code map'})` : '';
    bits.push(map.nested ? `has ${loops}, one inside another${how}` : `has ${loops}${map.loopCount === 1 ? how : ''}`);
  }
  if (map.firstCheck) bits.push(`checks \`${map.firstCheck.replace(/\s+/g, ' ')}\``);
  if (map.returns === 'true or false') bits.push('returns true or false');
  else if (map.returns) bits.push(`returns \`${map.returns.replace(/\s+/g, ' ')}\``);
  else if (map.prints) bits.push('prints its output');
  const what = bits.length > 1 ? `${bits.slice(0, -1).join(', ')} and ${bits.at(-1) as string}` : (bits[0] ?? 'runs');
  const time = verdict.infinite ? 'Time: **never ends** (infinite loop)' : verdict.time ? `Time **${verdict.time}**` : "Time: can't determine exactly";
  const space = verdict.space ? `extra space **${verdict.space}**` : "extra space: can't determine exactly";
  return `\`${map.fn}\` ${what}. ${time}, ${space}.`;
}
