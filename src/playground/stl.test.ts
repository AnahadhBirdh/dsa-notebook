// v4-stl in the interpreter (docs/STL_V4.md "Language features"): every expected output below is
// what g++ printed for the same program (value semantics, references, sorted maps, iterators, the
// algorithm functions); plus the warnings and errors the playground adds.

import { describe, expect, it } from 'vitest';
import { run } from './interpreter';

const H = '#include <bits/stdc++.h>\nusing namespace std;\n';
const out = (body: string) => {
  const r = run(H + body, { entry: 'main' });
  if (r.error) throw new Error(r.error.message);
  return r.output;
};

describe('STL programs print what g++ prints', () => {
  const cases: [string, string, string][] = [
    ['a copy is a copy', 'int main(){ vector<int> a = {1,2,3}; vector<int> b = a; b[0] = 9; cout << a[0] << b[0]; }', '19'],
    ['& shares, by value copies', 'void addRef(vector<int>& v){ v.push_back(4); }\nvoid addVal(vector<int> v){ v.push_back(5); }\nint main(){ vector<int> a = {1,2,3}; addRef(a); addVal(a); cout << a.size() << a.back(); }', '44'],
    ['map: sorted keys, [ ] starts at 0', 'int main(){ map<int,int> m; m[5] = 1; m[1] = 2; m[3]++; for (auto& p : m) cout << p.first << ":" << p.second << " "; cout << m.count(7) << m.size(); }', '1:2 3:1 5:1 03'],
    ['lower_bound / upper_bound / binary_search', 'int main(){ vector<int> v = {1,3,4,4,7}; cout << lower_bound(v.begin(), v.end(), 4) - v.begin() << " " << upper_bound(v.begin(), v.end(), 4) - v.begin() << " " << binary_search(v.begin(), v.end(), 5); }', '2 4 0'],
    ['sort + unique + erase', 'int main(){ vector<int> v = {3,1,1,2,3,2}; sort(v.begin(), v.end()); v.erase(unique(v.begin(), v.end()), v.end()); for (int x : v) cout << x; cout << " " << v.size(); }', '123 3'],
    ['greater<int>() and a lambda', 'int main(){ vector<int> v = {3,1,2}; sort(v.begin(), v.end(), greater<int>()); for (int x : v) cout << x; vector<int> w = {5,2,9}; sort(w.begin(), w.end(), [](int a, int b){ return a > b; }); for (int x : w) cout << x; }', '321952'],
    ['pairs sort by first, then second', 'int main(){ vector<pair<int,int>> v = {{2,1},{1,5},{2,0},{1,3}}; sort(v.begin(), v.end()); for (auto& p : v) cout << p.first << p.second << " "; pair<int,int> a = make_pair(1, 2); cout << (a < make_pair(1, 3)); }', '13 15 20 21 1'],
    ['set bounds, erase, find', 'int main(){ set<int> s = {5,1,3}; cout << *s.lower_bound(4) << *s.upper_bound(1) << *s.begin(); s.erase(3); cout << s.size() << (s.find(3) == s.end()); }', '53121'],
    ['auto& and int& change the elements', 'int main(){ vector<int> v = {1,2,3}; for (auto& x : v) x *= 2; for (int& y : v) y += 1; for (int x : v) cout << x << " "; }', '3 5 7 '],
    ['2D vector', 'int main(){ int n = 2, m = 3; vector<vector<int>> g(n, vector<int>(m, 7)); g[1][2] = 1; cout << g.size() << g[0].size() << g[1][2] << g[0][0]; }', '2317'],
    ['iterators', 'int main(){ vector<int> v = {4,5,6}; auto it = v.begin(); ++it; cout << *it; it = it + 1; cout << *it << (it - v.begin()); }', '562'],
    ['accumulate with 0LL is long long', 'int main(){ vector<int> v = {2000000000, 2000000000}; long long s = accumulate(v.begin(), v.end(), 0LL); cout << s; }', '4000000000'],
    ['sort / max_element / reverse on a C array', 'int main(){ int a[] = {5,3,9,1}; sort(a, a + 4); cout << a[0] << a[3] << *max_element(a, a + 4); reverse(a, a + 4); cout << a[0]; }', '1999'],
    ['insert / erase / pop_back / front', 'int main(){ vector<int> v = {1,2,3}; v.insert(v.begin() + 1, 9); v.erase(v.begin()); v.pop_back(); for (int x : v) cout << x; cout << v.front() << v.empty(); }', '9290'],
    ['unordered_map counting (range-for over { })', 'int main(){ unordered_map<int,int> f; for (int x : {3,1,3,3}) f[x]++; cout << f[3] << f.size() << f.count(2) << f.size(); }', '3202'],
    ['resize and assign', 'int main(){ vector<int> v; v.resize(3); v.assign(2, 7); v.resize(4, 1); for (int x : v) cout << x; }', '7711'],
  ];
  it.each(cases)('%s', (_name, body, expected) => {
    expect(out(body)).toBe(expected);
  });
});

describe('warnings and errors', () => {
  it('size() - 1 on an empty vector: the unsigned warning', () => {
    const r = run(`${H}int main(){ vector<int> v; int c = 0; for (int i = 0; i < v.size() - 1; i++) c++; cout << c; }`, { entry: 'main' });
    expect(r.warnings.join(' ')).toContain('size() is unsigned in C++');
  });
  it('printing while iterating an unordered container: the order note', () => {
    const r = run(`${H}int main(){ unordered_set<int> s = {3, 1, 2}; for (int x : s) cout << x; }`, { entry: 'main' });
    expect(r.warnings.join(' ')).toContain('is not fixed: a real compiler may print these in a different order');
  });
  it('out of range on a vector names the size', () => {
    expect(run(`${H}int main(){ vector<int> v = {1, 2}; cout << v[2]; }`, { entry: 'main' }).error?.message).toBe('Line 3: `v[2]` is out of range: v has 2 elements (indexes 0 … 1).');
  });
  it('a LeetCode result prints LeetCode style', () => {
    const r = run('vector<vector<int>> pairs(vector<int>& a) {\n    vector<vector<int>> out;\n    out.push_back({a[0], a[1]});\n    out.push_back({a[1], a[0]});\n    return out;\n}', { entry: 'pairs', args: { a: '[1,2]' } });
    expect(r.returnValue).toBe('[[1,2],[2,1]]');
  });
  it('a container passed by value counts its copy as extra memory; by reference it does not', () => {
    const byValue = run('int first(vector<int> v) {\n    return v[0];\n}', { entry: 'first', args: { v: '1, 2, 3, 4' } });
    const byRef = run('int first(vector<int>& v) {\n    return v[0];\n}', { entry: 'first', args: { v: '1, 2, 3, 4' } });
    expect(byValue.peakBytes).toBe(16);
    expect(byRef.peakBytes).toBe(0);
  });
  it('a returned container is the output, not extra memory', () => {
    const r = run('vector<int> squares(int n) {\n    vector<int> v;\n    for (int i = 0; i < n; i++) v.push_back(i * i);\n    return v;\n}', { entry: 'squares', args: { n: '100' } });
    expect(r.peakBytes).toBe(4); // only i
  });
  it('stack, queue, priority_queue: v6', () => {
    expect(run('void f(){ queue<int> q; }').error?.message).toContain('`queue` (it comes with v6: stacks, queues, heaps)');
  });
  it('in C, vector is still C++', () => {
    expect(run('void f(){ vector<int> v; }', { lang: 'c' }).error?.message).toContain('`vector` is C++ (the STL)');
  });
});
