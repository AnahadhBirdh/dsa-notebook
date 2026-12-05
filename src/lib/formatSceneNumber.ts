// The number format of Learn-mode scenes (docs/LEARN_MODE.md "Number format for scenes"), exactly,
// so the filled-in narration matches tests/scene-golden.json character for character:
//   booleans → "yes" / "no"; strings as they are
//   a non-integer below 10 → up to 3 decimals (0.001, 1.5); other non-integers are rounded first
//   integers (BigInt-safe), "−" (U+2212) for negatives:
//     ≥ 1,000 and an exact power of ten          → 10ⁿ        (10⁵, 10¹⁴)
//     ≥ 10⁶ and one digit times a power of ten   → d × 10ⁿ    (2 × 10⁹, 5 × 10⁷)
//     below 10¹⁰                                  → 2,147,483,647
//     otherwise one decimal of mantissa           → 9.2 × 10¹⁸

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const sup = (n: number) => String(n).split('').map((c) => SUP[c] ?? c).join('');
const MINUS = '−';

function formatInteger(x: bigint): string {
  if (x < 0n) return `${MINUS}${formatInteger(-x)}`;
  const digits = x.toString();
  const exp = digits.length - 1;
  const lead = digits[0] as string;
  const rest = digits.slice(1);
  const onlyZeros = /^0*$/.test(rest);
  if (x >= 1000n && lead === '1' && onlyZeros) return `10${sup(exp)}`;
  if (x >= 1_000_000n && onlyZeros) return `${lead} × 10${sup(exp)}`;
  if (x < 10_000_000_000n) return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  // one decimal of mantissa: 9223372036854775807 → 9.2 × 10¹⁸ (rounded half up on the digits)
  let mantissa = BigInt(digits.slice(0, 2));
  if (Number(digits[2] ?? '0') >= 5) mantissa += 1n;
  let e = exp;
  if (mantissa >= 100n) {
    mantissa /= 10n;
    e += 1;
  }
  const m = mantissa.toString();
  return `${m[0]}.${m[1]} × 10${sup(e)}`;
}

export function formatSceneNumber(v: number | bigint | boolean | string | null | undefined): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  if (typeof v === 'string') return v;
  if (typeof v === 'bigint') return formatInteger(v);
  if (!Number.isFinite(v)) return String(v);
  if (!Number.isInteger(v)) {
    if (Math.abs(v) < 10) {
      const text = Math.abs(v).toFixed(3).replace(/\.?0+$/, '');
      return v < 0 && text !== '0' ? `${MINUS}${text}` : text;
    }
    return formatInteger(BigInt(Math.round(v)));
  }
  return formatInteger(BigInt(v));
}
