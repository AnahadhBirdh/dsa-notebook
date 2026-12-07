import { describe, expect, it } from 'vitest';
import raw from '../data/practice-registry.json';
import { checkRegistry, classesOf, doneKey, loadRegistry, platformOf } from './registry';

describe('problem sheet (practice-registry.json v2)', () => {
  it('passes the schema and its totals add up', () => {
    const r = loadRegistry();
    expect(r.ok ? [] : r.errors).toEqual([]);
  });

  it('has 66 Prev Sem classes, 44 This Sem classes and 528 problems', () => {
    const r = loadRegistry();
    if (!r.ok) throw new Error(r.errors.join('\n'));
    expect(classesOf(r.registry, 'prev')).toHaveLength(66);
    expect(classesOf(r.registry, 'curr')).toHaveLength(44);
    expect(r.registry.classes.reduce((n, c) => n + c.problems.length, 0)).toBe(528);
    expect(r.registry.classes.filter((c) => c.problems.length === 0)).toHaveLength(12);
  });

  it('reports a wrong total instead of guessing', () => {
    const bad = { ...raw, totalProblems: 529 };
    const r = checkRegistry(bad);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join()).toContain('totalProblems is 529 but the classes have 528');
  });

  it('reports an unknown field or value', () => {
    const r = checkRegistry({ ...raw, classes: [{ ...raw.classes[0], batch: 'next' }] });
    expect(r.ok).toBe(false);
  });

  it('v3: every problem has an https link and problemsWithUrl agrees', () => {
    const r = loadRegistry();
    if (!r.ok) throw new Error(r.errors.join('\n'));
    const all = r.registry.classes.flatMap((c) => c.problems);
    expect(r.registry.schemaVersion).toBe(3);
    expect(all.filter((p) => p.url?.startsWith('https://'))).toHaveLength(528);
    expect(r.registry.problemsWithUrl).toBe(528);
    expect(checkRegistry({ ...raw, problemsWithUrl: 527 }).ok).toBe(false);
  });

  it('rejects a link that is not https', () => {
    const c = raw.classes.find((x) => x.problems.length > 0)!;
    const bad = { ...raw, classes: raw.classes.map((x) => (x === c ? { ...c, problems: [{ ...c.problems[0], url: 'javascript:alert(1)' }, ...c.problems.slice(1)] } : x)) };
    const r = checkRegistry(bad);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join()).toContain('must be an https link');
  });

  it('the site comes from the sheet, else from the link', () => {
    expect(platformOf({ name: 'a', type: 'classwork', difficulty: 'easy', platform: 'leetcode', url: 'https://www.geeksforgeeks.org/x' })).toBe('leetcode');
    expect(platformOf({ name: 'a', type: 'classwork', difficulty: 'easy', platform: '', url: 'https://www.interviewbit.com/problems/loopcmpl/' })).toBe('interviewbit');
    expect(platformOf({ name: 'a', type: 'classwork', difficulty: 'easy', platform: '', url: 'https://example.com/' })).toBeNull();
    expect(platformOf({ name: 'a', type: 'classwork', difficulty: 'easy', platform: '' })).toBeNull();
  });

  it('Done is saved per link (class + name without one)', () => {
    const p = { name: 'Super Pow', type: 'homework', difficulty: 'medium', platform: 'leetcode', url: 'https://leetcode.com/problems/super-pow/' } as const;
    expect(doneKey('a', p)).toBe(doneKey('b', p));
    expect(doneKey('a', { ...p, url: undefined })).toBe('a::Super Pow');
  });
});
