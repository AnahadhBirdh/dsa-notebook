import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MathText } from './MathText';

/** Rendered text with superscripts shown as [..], e.g. "10[8]". */
const show = (text: string) =>
  renderToStaticMarkup(<MathText text={text} />).replace(/<sup class="math-sup">([^<]*)<\/sup>/g, '[$1]');

describe('MathText (display only)', () => {
  it('digits and bracketed groups', () => {
    expect(show('10^18 × (1/10^8) = 10^10 sec')).toBe('10[18] × (1/10[8]) = 10[10] sec');
    expect(show('a^(m−n)')).toBe('a[m−n]');
  });
  it('a single letter: a^m / a^n = a^(m−n) is consistent', () => {
    expect(show('Basic math: a^m / a^n = a^(m−n)')).toBe('Basic math: a[m] / a[n] = a[m−n]');
  });
  it('leaves everything else as written', () => {
    expect(show('x^max stays')).toBe('x^max stays');
    expect(show('lone ^ stays')).toBe('lone ^ stays');
  });
});
