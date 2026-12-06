// A stack plate that is a call's box (Class 6.5): "main: a=10 b=5" → main + its variables.
/** "main: a=10 b=5 x=100 y=200" → the function and its variables (a call's box); else null. */
export function plateCall(item: string): { name: string; vars: string } | null {
  const m = /^([A-Za-z_]\w*)\s*:\s*(.+)$/.exec(item.trim());
  return m ? { name: m[1] as string, vars: m[2] as string } : null;
}
