// How values are printed, like C++ `cout` with its default settings:
// int / long long → plain digits; bool → 1 / 0; double → up to 6 significant digits (%g):
// 3.14159, 1.41421, 1e+06, 1.5e-05, inf, nan.

export type RuntimeType = 'int' | 'll' | 'double' | 'bool' | 'char';

export function formatDouble(x: number): string {
  if (Number.isNaN(x)) return 'nan';
  if (!Number.isFinite(x)) return x > 0 ? 'inf' : '-inf';
  if (x === 0) return Object.is(x, -0) ? '-0' : '0';
  const exp = Math.floor(Math.log10(Math.abs(x)));
  const rounded = Number(x.toPrecision(6));
  const e = Math.floor(Math.log10(Math.abs(rounded)));
  if (e < -4 || e >= 6 || exp < -4) {
    const [mantissa = '', power = '0'] = rounded.toExponential(5).split('e');
    const m = mantissa.replace(/\.?0+$/, '');
    const p = Number(power);
    return `${m}e${p < 0 ? '-' : '+'}${String(Math.abs(p)).padStart(2, '0')}`;
  }
  return rounded.toFixed(Math.max(0, 5 - e)).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
}

export function formatValue(value: unknown, type: RuntimeType): string {
  switch (type) {
    case 'bool':
      return value ? '1' : '0';
    case 'double':
      return formatDouble(value as number);
    case 'll':
      return (value as bigint).toString();
    case 'int':
      return String((value as number) | 0);
    case 'char':
      return charText(value as number);
  }
}

/** A char as it is shown in the Variables panel: 'a', '\n', or its code when it can't be shown. */
export function charText(code: number): string {
  const escapes: Record<number, string> = { 0: "'\\0'", 9: "'\\t'", 10: "'\\n'", 13: "'\\r'", 39: "'\\''", 92: "'\\\\'" };
  if (code in escapes) return escapes[code] as string;
  return code >= 32 && code < 127 ? `'${String.fromCharCode(code)}'` : String(code);
}

/** "1,000,000" */
export const withCommas = (n: number) => n.toLocaleString('en-US');
