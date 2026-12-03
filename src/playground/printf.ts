// C's printf / scanf format strings, formatted exactly like gcc (docs/LANGUAGES.md, tests/c-semantics.json):
//   %d %i %u %c %s %f %e %g %%, length l / ll (and h, hh), flags - 0 + space #, width, .precision
// Rounding of %f / %e follows glibc: the exact binary value, ties to even.

export type PrintfSpec =
  | { kind: 'text'; text: string }
  | { kind: 'conv'; conv: string; flags: string; width: number | null; precision: number | null; length: string };

const CONVS = 'diucsfFeEgGxXo';

export function parsePrintfFormat(fmt: string, error: (msg: string) => Error): PrintfSpec[] {
  const out: PrintfSpec[] = [];
  let text = '';
  for (let i = 0; i < fmt.length; i++) {
    const c = fmt[i] as string;
    if (c !== '%') {
      text += c;
      continue;
    }
    if (fmt[i + 1] === '%') {
      text += '%';
      i++;
      continue;
    }
    const m = /^%([-+ #0]*)(\d+)?(?:\.(\d*))?(hh|h|ll|l|L)?(.)?/.exec(fmt.slice(i));
    const conv = m?.[5];
    if (!m || !conv || !CONVS.includes(conv)) throw error(`printf: \`${(m?.[0] ?? '%').trim()}\` is not a format code the playground knows (use %d, %lld, %f, %.2f, %c, %s, %%)`);
    if (text) out.push({ kind: 'text', text });
    text = '';
    out.push({ kind: 'conv', conv, flags: m[1] ?? '', width: m[2] ? Number(m[2]) : null, precision: m[3] !== undefined ? Number(m[3] || '0') : null, length: m[4] ?? '' });
    i += m[0].length - 1;
  }
  if (text) out.push({ kind: 'text', text });
  return out;
}

/** The decimal digits of a double with `digits` after the point, rounded like glibc (exact value, ties to even). */
export function fixed(x: number, digits: number): string {
  if (!Number.isFinite(x)) return Number.isNaN(x) ? 'nan' : x > 0 ? 'inf' : '-inf';
  const neg = x < 0 || Object.is(x, -0);
  const ax = Math.abs(x);
  // the exact binary value as a fraction m / 2^k
  const [mant, exp] = decompose(ax);
  // value * 10^digits = mant * 10^digits / 2^k (k may be negative)
  let num = mant * 10n ** BigInt(digits);
  let den = 1n;
  if (exp < 0) den = 1n << BigInt(-exp);
  else num <<= BigInt(exp);
  let q = num / den;
  const r = num % den;
  const twice = r * 2n;
  if (twice > den || (twice === den && q % 2n === 1n)) q += 1n;
  let s = q.toString().padStart(digits + 1, '0');
  if (digits > 0) s = `${s.slice(0, -digits)}.${s.slice(-digits)}`;
  return `${neg ? '-' : ''}${s}`;
}

/** x = mant · 2^exp exactly (mant a whole number). */
function decompose(x: number): [bigint, number] {
  if (x === 0) return [0n, 0];
  const buf = new DataView(new ArrayBuffer(8));
  buf.setFloat64(0, x);
  const hi = buf.getUint32(0);
  const lo = buf.getUint32(4);
  const e = (hi >>> 20) & 0x7ff;
  let m = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  if (e === 0) return [m, -1074];
  m |= 1n << 52n;
  return [m, e - 1075];
}

function expForm(x: number, digits: number, upper: boolean): string {
  if (!Number.isFinite(x) || x === 0) {
    if (x === 0) return `${Object.is(x, -0) ? '-' : ''}${fixed(0, digits)}${upper ? 'E' : 'e'}+00`;
    return fixed(x, 0);
  }
  let e = Math.floor(Math.log10(Math.abs(x)));
  let m = fixed(x / 10 ** e, digits);
  if (Math.abs(Number(m)) >= 10) {
    e += 1;
    m = fixed(x / 10 ** e, digits);
  }
  return `${m}${upper ? 'E' : 'e'}${e < 0 ? '-' : '+'}${String(Math.abs(e)).padStart(2, '0')}`;
}

function general(x: number, precision: number, alt: boolean, upper: boolean): string {
  const p = precision === 0 ? 1 : precision;
  if (x === 0) return alt ? fixed(0, p - 1) : '0';
  const exp = Number(expForm(x, p - 1, false).split('e')[1]);
  let s = exp < -4 || exp >= p ? expForm(x, p - 1, upper) : fixed(x, Math.max(0, p - 1 - exp));
  if (!alt) s = s.replace(/(\.\d*?)0+(?=$|e|E)/, '$1').replace(/\.(?=$|e|E)/, '');
  return s;
}

/** Formats the values like gcc's printf. Values: int / char / bool as numbers, long long as bigint, double, text. */
export function formatPrintf(specs: readonly PrintfSpec[], values: readonly { ty: string; value: unknown }[]): string {
  let out = '';
  let k = 0;
  for (const s of specs) {
    if (s.kind === 'text') {
      out += s.text;
      continue;
    }
    const v = values[k++] as { ty: string; value: unknown };
    const left = s.flags.includes('-');
    const zero = s.flags.includes('0') && !left;
    const plus = s.flags.includes('+');
    const space = s.flags.includes(' ');
    let body: string;
    let numericBody = true;
    const asBig = (): bigint => (typeof v.value === 'bigint' ? v.value : typeof v.value === 'boolean' ? (v.value ? 1n : 0n) : BigInt(Math.trunc(v.value as number)));
    switch (s.conv) {
      case 'd':
      case 'i': {
        let n = asBig();
        if (s.length === 'h') n = BigInt.asIntN(16, n);
        else if (s.length === 'hh') n = BigInt.asIntN(8, n);
        body = n.toString();
        if (s.precision !== null) {
          const digits = body.replace('-', '').padStart(s.precision, '0');
          body = `${n < 0n ? '-' : ''}${s.precision === 0 && n === 0n ? '' : digits}`;
        }
        break;
      }
      case 'u':
      case 'x':
      case 'X':
      case 'o': {
        const bits = s.length === 'll' || s.length === 'l' ? 64 : 32;
        const n = BigInt.asUintN(bits, asBig());
        body = s.conv === 'u' ? n.toString() : s.conv === 'o' ? n.toString(8) : n.toString(16);
        if (s.conv === 'X') body = body.toUpperCase();
        if (s.flags.includes('#') && n !== 0n) body = (s.conv === 'o' ? '0' : s.conv === 'x' ? '0x' : s.conv === 'X' ? '0X' : '') + body;
        break;
      }
      case 'c':
        body = String.fromCharCode(Number(BigInt.asUintN(8, asBig())));
        numericBody = false;
        break;
      case 's':
        body = String(v.value);
        if (s.precision !== null) body = body.slice(0, s.precision);
        numericBody = false;
        break;
      case 'f':
      case 'F':
        body = fixed(v.value as number, s.precision ?? 6);
        if (s.flags.includes('#') && (s.precision ?? 6) === 0) body += '.';
        break;
      case 'e':
      case 'E':
        body = expForm(v.value as number, s.precision ?? 6, s.conv === 'E');
        break;
      default:
        body = general(v.value as number, s.precision ?? 6, s.flags.includes('#'), s.conv === 'G');
    }
    if (numericBody && !body.startsWith('-') && (s.conv === 'd' || s.conv === 'i' || 'fFeEgG'.includes(s.conv))) {
      if (plus) body = `+${body}`;
      else if (space) body = ` ${body}`;
    }
    const width = s.width ?? 0;
    if (body.length < width) {
      if (left) body = body.padEnd(width, ' ');
      else if (zero && numericBody && !(s.precision !== null && 'diuxXo'.includes(s.conv))) {
        const sign = /^[-+ ]/.test(body) ? (body[0] as string) : '';
        body = sign + body.slice(sign.length).padStart(width - sign.length, '0');
      } else body = body.padStart(width, ' ');
    }
    out += body;
  }
  return out;
}
