// A loop's check with its values filled in, for the nested-rows bubble and the Variables card
// (docs/UI_V2_5.md, PROMPTS-PART28.md items 4, 8, 10): "j<2^i" with j = 11, i = 4 →
// "11 < 2^4 = 16", true. Only simple tests between names, numbers and + − × ÷ % ^ (the notes write
// "2^i" for a power) and pow(a, b); anything else gives null and the caller keeps a plain sentence.

/** The condition of the loop on this line: the middle part of a for, or a while's test. */
export function loopCondition(code: string | undefined, line: number | undefined): string | null {
  if (!code || !line) return null;
  const text = code.split('\n')[line - 1] ?? '';
  const m = /\bfor\s*\([^;]*;([^;]*);/.exec(text) ?? /\bwhile\s*\((.*)\)\s*\{?\s*$/.exec(text);
  const cond = m?.[1]?.trim();
  return cond && /^[\w\s*/+%^(),-]+(<=|>=|<|>|==|!=)[\w\s*/+%^(),-]+$/.test(cond) ? cond : null;
}

/** The statement on a line, without its ";" ("print(\"Hello2\")", "j=j/2"). */
export function bodyText(code: string | undefined, line: number | undefined): string | null {
  if (!code || !line) return null;
  const t = (code.split('\n')[line - 1] ?? '').trim().replace(/;\s*(\/\/.*|#.*)?$/, '');
  return t && !/^[{}]+$/.test(t) ? t : null;
}

type Tok = { k: 'num'; v: number } | { k: 'op'; v: string };

function tokens(s: string): Tok[] | null {
  const out: Tok[] = [];
  const re = /\s*(\d+(?:\.\d+)?|pow|[-+*/%^(),])/y;
  let i = 0;
  while (i < s.length) {
    if (/\s/.test(s[i] as string)) {
      i++;
      continue;
    }
    re.lastIndex = i;
    const m = re.exec(s);
    if (!m) return null;
    const t = m[1] as string;
    out.push(/^\d/.test(t) ? { k: 'num', v: Number(t) } : { k: 'op', v: t });
    i = re.lastIndex;
  }
  return out;
}

/** + − × ÷ (whole numbers: C division) % ^ (power) pow(a, b), with brackets. */
function evaluate(src: string): number | null {
  const ts = tokens(src);
  if (!ts) return null;
  let p = 0;
  const peek = () => ts[p];
  const take = (v: string) => {
    const t = ts[p];
    if (t && t.k === 'op' && t.v === v) {
      p++;
      return true;
    }
    return false;
  };
  const atom = (): number | null => {
    const t = ts[p];
    if (!t) return null;
    if (t.k === 'num') {
      p++;
      return t.v;
    }
    if (t.v === '(') {
      p++;
      const v = sum();
      return v !== null && take(')') ? v : null;
    }
    if (t.v === '-') {
      p++;
      const v = atom();
      return v === null ? null : -v;
    }
    if (t.v === 'pow') {
      p++;
      if (!take('(')) return null;
      const a = sum();
      if (a === null || !take(',')) return null;
      const b = sum();
      return b !== null && take(')') ? a ** b : null;
    }
    return null;
  };
  const power = (): number | null => {
    const a = atom();
    if (a === null) return null;
    if (take('^')) {
      const b = power();
      return b === null ? null : a ** b;
    }
    return a;
  };
  const product = (): number | null => {
    let a = power();
    for (;;) {
      if (a === null) return null;
      const t = peek();
      if (!t || t.k !== 'op' || !['*', '/', '%'].includes(t.v)) return a;
      p++;
      const b = power();
      if (b === null) return null;
      a = t.v === '*' ? a * b : t.v === '/' ? (b === 0 ? NaN : Math.trunc(a / b)) : a % b;
    }
  };
  const sum = (): number | null => {
    let a = product();
    for (;;) {
      if (a === null) return null;
      const t = peek();
      if (!t || t.k !== 'op' || !['+', '-'].includes(t.v)) return a;
      p++;
      const b = product();
      if (b === null) return null;
      a = t.v === '+' ? a + b : a - b;
    }
  };
  const v = sum();
  return v !== null && p === ts.length && Number.isFinite(v) ? v : null;
}

export interface FilledCheck {
  /** "11 < 2^4 = 16" */
  text: string;
  result: boolean;
}

/** The condition with the values put in; a side that is a sum or power also shows its value. */
export function fillCheck(cond: string, values: Record<string, string | number | null | undefined>): FilledCheck | null {
  const m = /^(.*?)\s*(<=|>=|==|!=|<|>)\s*(.*)$/.exec(cond.trim());
  if (!m) return null;
  const [, left = '', op = '', right = ''] = m;
  const put = (side: string): { shown: string; value: number } | null => {
    let missing = false;
    const filled = side.replace(/[A-Za-z_]\w*/g, (name) => {
      if (name === 'pow') return name;
      const v = values[name];
      if (v === undefined || v === null || v === '' || v === '—' || !/^-?\d+(\.\d+)?$/.test(String(v))) {
        missing = true;
        return name;
      }
      return String(v);
    });
    if (missing) return null;
    const value = evaluate(filled);
    if (value === null) return null;
    const plain = filled.replace(/\s+/g, '');
    return { shown: /^-?\d+(\.\d+)?$/.test(plain) ? plain : `${plain} = ${value}`, value };
  };
  const a = put(left);
  const b = put(right);
  if (!a || !b) return null;
  const result = { '<': a.value < b.value, '<=': a.value <= b.value, '>': a.value > b.value, '>=': a.value >= b.value, '==': a.value === b.value, '!=': a.value !== b.value }[op as '<'];
  return { text: `${a.shown} ${op} ${b.shown}`, result };
}
