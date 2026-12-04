// Narration for the playground's step-through, generated from each traced event
// (docs/PLAYGROUND.md, "Trace"). Because it comes from real execution, the line, the variables and
// these words always describe the same moment.

import type { VariableRow } from '../lib/variables';
import type { ContainerOp, TraceEvent } from './interpreter';

export function narrateEvent(e: TraceEvent): string {
  const d = e.detail;
  const L = `Line ${e.line}`;
  switch (d.kind) {
    case 'array':
      return d.initialized
        ? `${L}: create \`${d.name}\` with **${d.size}** elements, all given values.`
        : `${L}: create \`${d.name}\` with **${d.size}** elements (no values yet).`;
    case 'declare':
      return d.initialized ? `${L}: create \`${d.name}\` = **${d.value}**.` : `${L}: create \`${d.name}\` (not given a value yet).`;
    case 'assign':
      return `${L}: \`${e.code}\` → ${d.name} goes from ${d.old} to **${d.value}**.`;
    case 'condition': {
      const values = d.values ? ` → ${d.values}` : '';
      const result = d.result ? '**true**' : '**false**';
      if (d.context === 'loop') return `${L}: check \`${e.code}\`${values} → ${result}, ${d.result ? 'go inside' : 'leave the loop'}.`;
      return `${L}: \`${e.code}\`${values} → ${result}, ${d.result ? 'run the block' : 'skip the block'}.`;
    }
    case 'print':
      return `${L}: print → output **${d.text.replace(/\n/g, ' ⏎ ')}**.`;
    case 'call': {
      // rule 4: the values are copied into the parameters; each call gets its own box (frame)
      const copies = d.copies ?? [];
      if (!d.fn) return `${L}: call \`${d.call}\`.`;
      const what = copies.length === 0 ? `${d.fn} takes no values` : `${listText(copies.map((c) => c.value))} ${copies.length === 1 ? 'is' : 'are'} copied into ${listText(copies.map((c) => c.param))}`;
      return `${L}: call \`${d.call}\`: ${what}. ${d.fn} gets its own box.`;
    }
    case 'return': {
      const back = d.callLine !== undefined && d.callLine !== null ? d.callLine : null;
      if (d.end) return `${L}: ${d.fn} ends (last line).${back !== null ? ` Back to line ${back}.` : ''}`;
      if (d.value === null) {
        if (d.early) return `${L}: \`return;\` ends ${d.fn} now; the lines after it are skipped.`;
        return back !== null ? `${L}: \`return;\` ends ${d.fn}. Back to line ${back}.` : `${L}: return from \`${d.fn}\`.`;
      }
      if (back === null) return `${L}: return **${d.value}**.`;
      const becomes = d.callText ? `, \`${d.callText}\` becomes **${d.value}**` : '';
      const dropped = d.dropped ? ` The returned ${d.value} is not stored or printed, so it is dropped.` : '';
      return `${L}: return **${d.value}**. ${d.fn}'s box is removed; back on line ${back}${becomes}.${dropped}`;
    }
    case 'container':
      return narrateContainer(L, e.code, d.name, d.detail);
  }
}

/** "a", "a and b", "a, b and c" */
function listText(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1) ?? ''}`;
}

/** A container operation in plain words (docs/STL_V4.md "Pictures": the cost made visible). */
function narrateContainer(L: string, code: string, name: string, d: ContainerOp): string {
  switch (d.op) {
    case 'push':
      return d.grew
        ? `${L}: \`${code}\`: ${name} was full (capacity ${d.grew.from}), so a new block of ${d.grew.to} is made and every element is copied there. This is why push_back is O(1) on average: the copying only happens when the size doubles.`
        : `${L}: \`${code}\` puts the value at index ${d.index}: there was room, so nothing moves (O(1)).`;
    case 'pop':
      return `${L}: \`${code}\` removes the last element (O(1)).`;
    case 'insert':
      return `${L}: \`${code}\` puts the value at index ${d.index}: ${d.shifted === 0 ? 'nothing after it has to move' : `the **${d.shifted}** element${d.shifted === 1 ? '' : 's'} after it each move one place right (O(N))`}.`;
    case 'erase':
      return `${L}: \`${code}\` removes index ${d.index}: ${d.shifted === 0 ? 'nothing after it has to move' : `the **${d.shifted}** element${d.shifted === 1 ? '' : 's'} after it each move one place left (O(N))`}.`;
    case 'hash': {
      const where = `bucket ${d.bucket}`;
      if (d.action === 'find') return `${L}: \`${code}\`: hash ${d.key} → look only in ${where}: ${d.found ? '**found**' : '**not there**'} (O(1) on average).`;
      if (d.action === 'insert') return d.found ? `${L}: \`${code}\`: ${d.key} is already in ${where}, so nothing is added.` : `${L}: \`${code}\`: hash ${d.key} → add it to ${where} (O(1) on average).`;
      if (d.action === 'erase') return `${L}: \`${code}\`: hash ${d.key} → ${d.found ? `remove it from ${where}` : `it isn't in ${where}`} (O(1) on average).`;
      return `${L}: \`${code}\`: hash ${d.key} → ${where}${d.found ? '' : ' (a new key, starting at 0)'}.`;
    }
    case 'tree': {
      const verb = d.action === 'find' ? (d.found ? 'found' : 'not there') : d.action === 'insert' ? (d.found ? 'already there' : 'added in sorted place') : d.action === 'erase' ? (d.found ? 'removed' : 'not there') : d.found ? 'updated' : 'added in sorted place, starting at 0';
      return `${L}: \`${code}\`: ${d.key} is ${verb}. The keys stay sorted (a balanced tree inside), so each step is O(log N).`;
    }
    default:
      return `${L}: \`${code}\`.`;
  }
}

/** The Variables panel rows for an event: every variable (changes marked) + the condition tested now. */
export function traceRows(event: TraceEvent, prev: TraceEvent | null): VariableRow[] {
  const before = new Map((prev?.vars ?? []).map((v) => [v.name, v.value]));
  const rows: VariableRow[] = event.vars.map((v) => {
    const old = before.get(v.name);
    const changed = prev !== null && old !== undefined && old !== v.value;
    const row: VariableRow = { name: v.name, value: v.value, old: changed && !v.array ? (old ?? null) : null, changed, tested: false };
    return v.array ? { ...row, array: v.array } : row;
  });
  const d = event.detail;
  if (d.kind === 'condition') {
    rows.push({ name: event.code, value: `${d.values ? `${d.values} → ` : ''}${d.result}`, old: null, changed: false, tested: true });
  }
  return rows;
}

