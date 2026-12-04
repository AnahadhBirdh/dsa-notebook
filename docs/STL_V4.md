# v4: STL and LeetCode format (spec)

Students paste LeetCode / GFG code all the time. v4 makes it **run, animate and get correct TC/SC**.
Same rules as before: every number from real execution or the cost model, never guessed; anything
still unsupported gets the clear "not supported yet" message (Part 17).

## Language features (C++ front end → IR)

- **vector**: `vector<T> v;`, `vector<T> v(n)`, `v(n, x)`, `{1, 2, 3}`, `vector<vector<int>> g(n,
  vector<int>(m, 0))`; `[]`, `at`, `size`, `empty`, `push_back`, `pop_back`, `back`, `front`,
  `clear`, `resize`, `assign`, `insert(pos, x)`, `erase(pos)` / `erase(first, last)`, `begin()`,
  `end()`, `begin() + k`, construction from a range `vector<int>(s.begin(), s.end())`, returning
  `{a, b}` and `{}`. `size()` is unsigned in C++: `v.size() - 1` on an empty vector wraps (show the
  warning, like int overflow).
- **pair**: `pair<A,B>`, `{a, b}`, `make_pair`, `.first`, `.second`, comparison (first, then second).
- **range-for**: `for (int x : v)`, `for (auto& x : v)`, `for (const auto& p : m)`, `auto`.
- **unordered_map / unordered_set**: `[]` (creates a missing key with 0), `insert`, `find` / `end`,
  `count`, `erase(key)`, `size`, `empty`, iteration, construction from a range.
- **map / set**: same operations, iteration in sorted key order; `lower_bound` / `upper_bound`.
- **algorithm / numeric**: `sort` (default, `greater<int>()`, lambda comparator), `reverse`, `swap`,
  `min`, `max`, `min_element`, `max_element`, `accumulate`, `count`, `find`, `binary_search`,
  `lower_bound`, `upper_bound`, `unique` (+ erase idiom).
- **References and copies**: `vector<int>& v` (no copy), `const vector<int>& v`, and **by value**
  `vector<int> v` (a real copy: O(N) time and space, counted and shown).
- **LeetCode format**: `class Solution { public: … };` with methods (and private helper methods).
  Detect it automatically: the entry dropdown lists the methods ("Solution::twoSum"); inputs accept
  LeetCode syntax (`[2,7,11,15]`, `[[1,2],[3,4]]`, `9`), and the return value is printed LeetCode
  style (`[0,1]`). Explain my code says "LeetCode-style class: here is how twoSum works".
- **Headers**: `<vector>`, `<unordered_map>`, `<unordered_set>`, `<map>`, `<set>`, `<algorithm>`,
  `<numeric>`, `<utility>`, `<climits>`, and `<bits/stdc++.h>`. (`string` comes in v3; `stack`,
  `queue`, `priority_queue` in v6: clear "not yet" message.)

**Iteration order of unordered containers**: it depends on the compiler's hash table. The
interpreter uses its own order and, if the program prints while iterating an unordered container,
shows "The order of an unordered_map is not fixed: a real compiler may print these in a different
order." Tests never depend on that order.

## Cost model additions (COMPLEXITY.md table)

| Operation | Time | Extra space |
|---|---|---|
| copy of a vector/map/set (by-value parameter, `auto v2 = v`) | O(size) | O(size) |
| `push_back`, `pop_back`, `back`, `[]`, `size` | O(1) (push_back amortised) | grows the vector |
| `insert(pos, x)`, `erase(pos)` | O(elements after pos) | – |
| `sort` | O(N log N) | O(log N) |
| `reverse`, `accumulate`, `min/max_element`, `count`, `find` (algorithm), `unique` | O(N) | O(1) |
| `binary_search`, `lower_bound`, `upper_bound` (on vectors) | O(log N) | O(1) |
| unordered_map/set `[]`, `insert`, `find`, `count`, `erase` | O(1) average, O(N) worst | 1 entry |
| map/set operations | O(log N) | 1 entry |
| constructing a container from a range | O(N) (set/map: O(N log N)) | O(N) |
| iterating a container | O(size) | – |

Verdict kind for code whose bound depends on hashing: **average** ("O(N) average; O(N²) worst case
if many hash collisions"). Interviewers expect the average answer; show both.

**Amortised inner loops**: `longestConsecutive` has a `while` inside a `for`, but the inner loop
only runs from the start of each run, so all inner rounds together are ≤ N → O(N). Static analysis
must handle "inner loop guarded by a start condition over a set" as a sum (like a variable that is
never reset); the golden case checks it.

## Space (Class 6 rules with containers)

- Containers created in the function are auxiliary: elements × element size (int 4 B, long long 8 B,
  pair<int,int> 8 B; container overhead is not counted in bytes but noted).
- A returned container is **output**, not auxiliary (prefix, reversedCopy, distinctInWindows' res).
- A by-value container parameter is a copy made for this call: auxiliary (O(size)), and in recursion
  it is kept in every frame (pass-by-value recursion: O(N²) memory).

## Pictures (Explain my code)

- **vector**: cells with indexes, plus `size` and `capacity`; on `push_back` past capacity, show the
  capacity doubling and the copy into new memory (labelled "this is why push_back is O(1) on
  average"). `erase(begin())` animates every element shifting left (the O(N) cost made visible).
- **unordered_map / set**: a simplified hash table: buckets 0…B−1, each key going to bucket
  (hash % B) as a chain; `find` lights the bucket it checks. Labelled "how hashing works (simplified;
  a real compiler's buckets differ)".
- **map / set**: keys as a sorted row (a balanced tree is mentioned in the narration, drawn later in
  v7).
- **pair**: a two-part box (first | second).
- Patterns (links when the lessons exist): `hash-lookup` (seen set / need-map), `frequency-map`,
  `sort-then-scan`, `sliding-window-map`, and warnings: `erase-front-in-loop`,
  `insert-front-in-loop`, `pass-by-value-copy` ("copies the whole vector on every call; use
  const vector<int>&"), `size-minus-one-unsigned`.

## Tests (release rule: 0 wrong)

`tests/complexity-golden-v4.json`: 23 programs (Two Sum, contains duplicate, the student's
findDuplicates, count distinct by sorting, frequency map, prefix with push_back, grid sum, merge
intervals, two pointers on a vector, longest consecutive sequence, subarray sum = k, distinct in
every window, top k frequent, LeetCode binary search, three traps (erase front, insert front,
pass-by-value recursion), sorted unique with set, count pairs with difference k, Kadane in LeetCode
format, rotate matrix, library-only (accumulate/min/max), contains nearby duplicate).
For each:
- `sampleOutput` is exactly what g++ prints for `sampleMain` (or the program's own `main`): the
  interpreter must print the same;
- `measuredLoops`: loop bodies + calls counted in an instrumented g++ build (library costs not
  included; e.g. accumulate-minmax has 1 call and no loops);
- `timingO2`: wall-clock fit at -O2; it clearly confirms the three O(N²) traps, and is only a
  sanity check elsewhere (timing cannot separate N from N log N);
- `time`, `aux`, `verdictKind` (exact / average): the expected analyzer answer.
Also: the Part 17 suites must still pass, and style variants of these programs will be added later
with the same generator (once the interpreter runs them).
