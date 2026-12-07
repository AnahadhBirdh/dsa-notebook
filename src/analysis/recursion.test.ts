// Divide-and-conquer recursion (merge sort on a vector, 2026-12): the recurrence and its recursion
// tree in "How we know", the vector tied to the range end, and merge's push_back temp in the space.
// Expected values checked with g++ (Apple clang 17): steps 2·N·log₂N, stack log₂N + 1, temp N.
import { describe, expect, it } from 'vitest';
import { parseProgram } from '../playground/parser';
import { sizeRoles } from './roles';
import { analyzeSource } from './analyze';
import { formatCx, parseCx } from './cx';
import { recursionTree } from './static';

const MERGE_SORT = `#include <bits/stdc++.h>
using namespace std;

void merge(vector<int>& a, int l, int mid, int r) {
    vector<int> temp;
    int i = l, j = mid + 1;
    while (i <= mid && j <= r) {
        if (a[i] <= a[j]) temp.push_back(a[i++]);
        else temp.push_back(a[j++]);
    }
    while (i <= mid) temp.push_back(a[i++]);
    while (j <= r) temp.push_back(a[j++]);
    for (int k = l; k <= r; k++) a[k] = temp[k - l];
}

void mergeSort(vector<int>& a, int l, int r) {
    if (l >= r) return;
    int mid = (l + r) / 2;
    mergeSort(a, l, mid);
    mergeSort(a, mid + 1, r);
    merge(a, l, mid, r);
}

int main() {
    vector<int> a = {5, 2, 9, 1, 7, 3, 8, 6};
    mergeSort(a, 0, a.size() - 1);
    for (int x : a) cout << x << " ";
    return 0;
}
`;

describe('merge sort on a vector', () => {
  it('time O(N log N) and space O(N), both read from the code and confirmed by running', () => {
    const a = analyzeSource(MERGE_SORT);
    expect(a.focus).toBe('mergeSort');
    expect(a.sizes).toEqual(['r']);
    expect([a.time.text, a.time.status]).toEqual(['O(N log N) ✓', 'confirmed']);
    expect([a.space.text, a.space.status]).toEqual(['O(N) ✓', 'confirmed']);
    expect(a.reasons).toContain('Line 16: `mergeSort` calls itself 2 times with half the range (l…mid), half the range (mid+1…r) → T(N) = 2T(N/2) + N → O(N log N) (Master theorem); the stack is log₂N + 1 calls deep');
    expect(a.reasons).toContain('Line 16: Recursion tree: level k has 2^k calls on N/2^k elements, each doing about N/2^k work → N per level; there are log₂N + 1 levels, all doing the same → N × (log₂N + 1) → O(N log N)');
    // merge's temp (push_back in the forward-moving loops) is sized N, not 1
    expect(a.spaceFormula).toContain('merge(…) 4N + 32 B');
  });

  it('a vector worked on as a range (l, r) without .size() has r + 1 elements: one size, not two', () => {
    const fn = parseProgram(MERGE_SORT).functions.find((f) => f.name === 'mergeSort')!;
    const roles = sizeRoles(fn);
    expect(roles.sizes).toEqual(['r']);
    expect(roles.arrayLength.get('a')).toBe('r');
    // reading .size() keeps the vector's own length as its size
    const own = parseProgram('int total(vector<int>& a, int l, int r) { int s = 0; for (int i = l; i <= r && i < (int)a.size(); i++) s += a[i]; return s; }').functions[0]!;
    expect(sizeRoles(own).containers.has('a')).toBe(true);
  });
});

describe('the recursion tree, in words', () => {
  const cx = (s: string) => parseCx(s)!;
  it('a = b^d: every level the same (merge sort, binary search)', () => {
    expect(recursionTree(2, 2, cx('O(N)'), 'N', cx('O(N log N)'))).toBe('Recursion tree: level k has 2^k calls on N/2^k elements, each doing about N/2^k work → N per level; there are log₂N + 1 levels, all doing the same → N × (log₂N + 1) → O(N log N)');
    expect(recursionTree(1, 2, cx('O(1)'), 'N', cx('O(log N)'))).toBe('Recursion tree: level k has 1 call on N/2^k elements, each doing constant work → constant per level; there are log₂N + 1 levels, all doing the same → (log₂N + 1) → O(log N)');
  });
  it('a > b^d: the leaves dominate; a < b^d: the top call dominates', () => {
    expect(recursionTree(2, 2, cx('O(1)'), 'N', cx('O(N)'))).toContain('the work grows towards the bottom, where the 2^(log₂N) = N leaves dominate → O(N)');
    expect(recursionTree(2, 2, cx('O(N^2)'), 'N', cx('O(N^2)'))).toContain("the work shrinks level by level, so the top call's N² dominates → O(N²)");
  });
  it('no tree text when f has a log factor (never a confident wrong working)', () => {
    expect(recursionTree(2, 2, cx('O(N log N)'), 'N', cx('O(N (log N)^2)'))).toBeNull();
  });
  it('formats as expected', () => expect(formatCx(cx('O(N log N)'))).toBe('O(N log N)'));
});
