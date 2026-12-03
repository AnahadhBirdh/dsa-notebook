// Narration for the playground's step-through, generated from each traced event
// (docs/PLAYGROUND.md, "Trace"). Because it comes from real execution, the line, the variables and
// these words always describe the same moment.

import type { VariableRow } from '../lib/variables';
import type { TraceEvent } from './interpreter';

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
    case 'call':
      return `${L}: call \`${d.call}\`.`;
    case 'return':
      return d.value === null ? `${L}: return from \`${d.fn}\`.` : `${L}: return **${d.value}**.`;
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

