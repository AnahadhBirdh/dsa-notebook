// Narration for code that reads arrays at a variable index (PROMPTS-PART30.md, Phase 116, item 4).
// It says which cells the pointers are on, what was compared (with the values), and what that leads
// to, for example:
//   "left = 1, right = 9: height[1] = 2 < height[9] = 6, so the left side moves."
//   "height[1] = 2 < leftMax = 5, so water += 5 − 2 = 3 (water = 3)."
// Only for events whose code reads a 1D array or vector at a variable (otherwise null, and the
// usual narration is used). Generated from the real run, so the numbers are the trace's.
import type { TraceEvent, TraceVar } from './interpreter';

const REF = /\b([A-Za-z_]\w*)\s*\[\s*([A-Za-z_]\w*)\s*\]/g;
const OPS = ['<=', '>=', '==', '!=', '<', '>'] as const;
const NOT: Record<(typeof OPS)[number], string> = { '<=': '>', '>=': '<', '==': '≠', '!=': '=', '<': '≥', '>': '≤' };
const SHOW: Record<(typeof OPS)[number], string> = { '<=': '≤', '>=': '≥', '==': '=', '!=': '≠', '<': '<', '>': '>' };
const SIDES = new Set(['left', 'right']);

const valueOf = (vars: readonly TraceVar[], name: string) => vars.find((v) => v.name === name && !v.array && !v.container)?.value;
const arrayOf = (vars: readonly TraceVar[], name: string) => vars.find((v) => v.name === name && v.array && v.array.dims.length === 1)?.array;

/** The array reads in this code (`height[left]`), with the index variable's value and the cell's. */
function refs(code: string, vars: readonly TraceVar[]): { text: string; array: string; index: string; at: number; value: string }[] {
  const out: { text: string; array: string; index: string; at: number; value: string }[] = [];
  for (const m of code.matchAll(REF)) {
    const a = arrayOf(vars, m[1] as string);
    const at = Number(valueOf(vars, m[2] as string));
    if (!a || !Number.isInteger(at)) continue;
    const value = a.cells[0]?.[at] ?? (a.tail && at >= (a.dims[0] ?? 0) - a.tail.length ? a.tail[at - ((a.dims[0] ?? 0) - a.tail.length)] : undefined);
    if (value === undefined) continue;
    out.push({ text: m[0], array: m[1] as string, index: m[2] as string, at, value });
  }
  return out;
}

/** `height[left]` → "height[1] = 2"; `leftMax` → "leftMax = 5"; numbers stay. */
function side(expr: string, vars: readonly TraceVar[]): string {
  const t = expr.trim();
  const r = refs(t, vars);
  if (r.length === 1 && r[0]?.text === t) return `${r[0].array}[${r[0].at}] = ${r[0].value}`;
  const v = /^[A-Za-z_]\w*$/.test(t) ? valueOf(vars, t) : undefined;
  if (v !== undefined) return `${t} = ${v}`;
  return t;
}

/** Each variable and array read replaced by its value: `leftMax - height[left]` → "5 − 2". */
function values(expr: string, vars: readonly TraceVar[]): string {
  let out = expr;
  for (const r of refs(expr, vars)) out = out.replace(r.text, r.value);
  out = out.replace(/\b[A-Za-z_]\w*\b/g, (name) => valueOf(vars, name) ?? name);
  return out.replace(/\s*-\s*/g, ' − ').replace(/\s*\+\s*/g, ' + ').replace(/\s*\*\s*/g, ' × ').trim();
}

/** One comparison `a < b` (null: not a single comparison). */
function comparison(code: string): { lhs: string; op: (typeof OPS)[number]; rhs: string } | null {
  if (/&&|\|\|/.test(code)) return null;
  for (const op of OPS) {
    const k = code.indexOf(op);
    if (k > 0) {
      // `<` inside `<=` was matched first; don't take `<` from `<<`
      if ((op === '<' || op === '>') && code[k + 1] === op) return null;
      return { lhs: code.slice(0, k), op, rhs: code.slice(k + op.length) };
    }
  }
  return null;
}

/** The pointers this code uses: "left = 1, right = 9: " (empty: none). */
function pointersText(code: string, vars: readonly TraceVar[]): string {
  const names = [...new Set([...code.matchAll(REF)].map((m) => m[2] as string))].filter((n) => valueOf(vars, n) !== undefined);
  return names.length ? `${names.map((n) => `${n} = ${valueOf(vars, n)}`).join(', ')}: ` : '';
}

/** A pointer variable of an array in this event (moved by `left++`, `right--`, `i += 1`). */
function isPointer(name: string, vars: readonly TraceVar[]): boolean {
  return vars.some((v) => v.array?.pointers.some((p) => p.name === name));
}

/** What an assignment does, in short: "the left side moves" or "water += 5 − 2 = 3 (water = 3)". */
function effect(e: TraceEvent, before: readonly TraceVar[]): string | null {
  const d = e.detail;
  if (d.kind !== 'assign') return null;
  if (isPointer(d.name, before) || isPointer(d.name, e.vars)) {
    const step = Number(d.value) - Number(d.old);
    if (SIDES.has(d.name)) return `the ${d.name} side moves`;
    return `${d.name} moves ${step > 0 ? 'right' : 'left'} (${d.old} → ${d.value})`;
  }
  const m = /^\s*([A-Za-z_]\w*)\s*([+\-*/]?=)\s*(.+)$/.exec(e.code);
  if (!m) return `${d.name} becomes ${d.value}`;
  const [, name, op, rhs] = m as unknown as [string, string, string, string];
  const shown = values(rhs, before);
  if (op === '=') {
    // `leftMax = height[left]` → "leftMax = height[0] = 5"
    const one = refs(rhs, before);
    if (one.length === 1 && one[0]?.text === rhs.trim()) return `${name} = ${one[0].array}[${one[0].at}] = ${one[0].value}`;
    return /^-?\d+(\.\d+)?$/.test(shown) ? `${name} = ${shown}` : `${name} = ${shown} = ${d.value}`;
  }
  const change = op === '+=' ? Number(d.value) - Number(d.old) : op === '-=' ? Number(d.old) - Number(d.value) : null;
  const result = change !== null && Number.isFinite(change) && !/^-?\d+(\.\d+)?$/.test(shown) ? ` = ${change}` : '';
  return `${name} ${op} ${shown}${result} (${name} = ${d.value})`;
}

/** The narration for event k, or null when it reads no array at a variable index. */
export function narrateArrayEvent(events: readonly TraceEvent[], k: number): string | null {
  const e = events[k];
  if (!e) return null;
  const d = e.detail;
  const before = k > 0 ? (events[k - 1]?.vars ?? e.vars) : e.vars;
  if (d.kind === 'condition') {
    if (refs(e.code, e.vars).length === 0) return null;
    const c = comparison(e.code);
    const said = c ? `${side(c.lhs, e.vars)} ${d.result ? SHOW[c.op] : NOT[c.op]} ${side(c.rhs, e.vars)}` : `\`${e.code}\` is **${d.result}**`;
    // what it leads to, up to the loop's next check: when it opens more `if`s, the pointer that
    // moves this round ("the left side moves"); otherwise the next thing it changes
    const effects: { text: string; pointer: boolean }[] = [];
    let opensIf = false;
    for (let j = k + 1; j < events.length; j++) {
      const n = events[j] as TraceEvent;
      if (n.depth !== e.depth) continue;
      if (n.detail.kind === 'condition') {
        if (n.detail.context === 'loop') break;
        if (effects.length === 0) opensIf = true;
        continue;
      }
      const prevVars = events[j - 1]?.vars ?? n.vars;
      const text = effect(n, prevVars);
      if (text) effects.push({ text, pointer: n.detail.kind === 'assign' && (isPointer(n.detail.name, prevVars) || isPointer(n.detail.name, n.vars)) });
      if (!opensIf && effects.length) break;
    }
    const then = (opensIf ? (effects.find((x) => x.pointer) ?? effects[0]) : effects[0])?.text ?? null;
    const fallback = d.context === 'loop' ? (d.result ? 'go inside the loop' : 'the loop ends') : d.result ? 'run the block' : 'skip the block';
    return `${pointersText(e.code, e.vars)}${said}, so ${then ?? fallback}.`;
  }
  if (d.kind === 'assign') {
    if (refs(e.code, before).length === 0) return null;
    const what = effect(e, before);
    return what ? `\`${e.code}\` → ${what}.` : null;
  }
  return null;
}
