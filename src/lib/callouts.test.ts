import { describe, expect, it } from 'vitest';
import { splitCallouts } from './callouts';

describe('splitCallouts', () => {
  it('ANALOGY: the first extra line is Picture it', () => {
    expect(splitCallouts('ANALOGY', ['A tray is one second.', 'More.'])).toEqual({ callouts: [{ kind: 'picture', text: 'A tray is one second.' }], rest: ['More.'] });
  });
  it('Careful / Notice lines become callouts, word for word; others stay Extra', () => {
    const r = splitCallouts('CONCEPT', ['Careful: int overflows.', 'The rest.', 'Notice the 10⁸.']);
    expect(r.callouts).toEqual([
      { kind: 'careful', text: 'Careful: int overflows.' },
      { kind: 'notice', text: 'Notice the 10⁸.' },
    ]);
    expect(r.rest).toEqual(['The rest.']);
  });
  it('no extra', () => {
    expect(splitCallouts('TRY IT', undefined)).toEqual({ callouts: [], rest: [] });
  });
});
