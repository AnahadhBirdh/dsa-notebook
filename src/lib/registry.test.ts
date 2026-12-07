import { describe, expect, it } from 'vitest';
import raw from '../data/practice-registry.json';
import { checkRegistry, classesOf, loadRegistry } from './registry';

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
});
