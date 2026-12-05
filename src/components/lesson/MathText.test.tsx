import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MathText } from './MathText';

/** Rendered text with superscripts shown as [..], e.g. "10[8]". */
const show = (text: string) =>
  renderToStaticMarkup(<MathText text={text} />)
    .replace(/^<span class="math-text">|<\/span>$/g, '')
    .replace(/<sup class="math-sup">([^<]*)<\/sup>/g, '[$1]')
    .replace(/<sub class="math-sub">([^<]*)<\/sub>/g, '{$1}');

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
  it('is one span, whatever the text (so a flex parent sees one child)', () => {
    const html = renderToStaticMarkup(<MathText text="About 4^N/2 (2^N(2^N + 1)/2)" />);
    expect(html.startsWith('<span class="math-text">')).toBe(true);
    expect(html.match(/<span class="math-text">/g)).toHaveLength(1);
  });
  it('subscripts, log2 and sqrt', () => {
    expect(show('x_1 + a_i')).toBe('x{1} + a{i}');
    expect(show('is_prime stays')).toBe('is_prime stays');
    expect(show('log2N and log2(N)')).toBe('<span>log{2}</span>N and <span>log{2}</span>(N)');
    expect(show('sqrt(N)')).toBe('√(N)');
  });
});
