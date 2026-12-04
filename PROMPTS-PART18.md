# Build plan, part 18: v4 STL + LeetCode format

Build after Part 17. Unzip into `dsa-notebook`:
- `docs/STL_V4.md`: the spec (features, LeetCode format, cost model, space rules, pictures, tests)
- `tests/complexity-golden-v4.json`: 23 programs checked with g++ (exact outputs, loop counts,
  timing)
- `tests/make-v4-key.py`: the script that made it (needs g++)
- `PROMPTS-PART18.md` (this file)

Commit: `git add -A && git commit -m "Spec: v4 STL + LeetCode"`

---

## Phase 64: run the STL in the interpreter

```
Read docs/STL_V4.md "Language features". Add to the C++ front end / IR / interpreter: vector (all
listed operations, 2D, from-range, {a, b} returns), pair, range-for and auto, unordered_map/set,
map/set (sorted iteration, lower/upper_bound), the algorithm/numeric functions, references vs
by-value copies (a by-value container parameter really copies), size() unsigned wrap warning, the
unordered-iteration-order note, and the headers. Remove these from the "not supported yet" list.
Tests: for every case in tests/complexity-golden-v4.json, running sampleMain (or the program's main)
must print exactly sampleOutput. Also: the student's findDuplicates program prints "20 10".
Run build, lint, test.
```

---

## Phase 65: LeetCode format

```
Read docs/STL_V4.md "LeetCode format". Support class Solution { public: ... } (methods, private
helpers), auto-detect it, list methods in the entry dropdown as Solution::name, LeetCode-syntax
inputs ([1,2,3], [[1,2],[3,4]], numbers) and LeetCode-style printed results ([0,1]). Practice and
Explain my code accept it too. Tests: the 3 LeetCode cases in golden v4 run from their inputs with
the right results.
Run build, lint, test.
```

---

## Phase 66: complexity with containers

```
Read docs/STL_V4.md "Cost model additions" and "Space". Add the operations to the cost model, the
"average" verdict kind for hash containers (with the worst-case line), by-value copies (time and
space, also kept in every recursion frame), output containers not counted as auxiliary, library
calls without loops (accumulate etc.) counted, and the amortised inner loop (longestConsecutive).
Measurement must use the cost model for library calls (count sort as N log₂ N, erase(pos) as the
elements shifted, etc.).
Release rule: tests/complexity-golden-v4.json 0 wrong (time, aux, verdictKind), and every older suite
still 0 wrong. Show me the summary lines.
```

---

## Phase 67: pictures and patterns

```
Read docs/STL_V4.md "Pictures". Build the vector picture (size/capacity, doubling on push_back,
shifting on erase/insert), the simplified hash table, the sorted map/set row and the pair box, plus
the patterns and warnings listed. Explain my code on: Two Sum (LeetCode), the student's
findDuplicates, erase-front-loop (warning + shifting animation), pass-by-value-recursion (warning).
Add these 4 to tests/explain-fixtures.json with the expected patterns, warnings and pictures.
Run build, lint, test. Commit, push, deploy.
```

**Check yourself** on the live site
- Paste the findDuplicates program from earlier: it runs, prints `20 10`, shows `seen` filling the
  hash table; time **O(N) average**, extra space **O(N)**.
- Paste LeetCode Two Sum (class Solution): pick Solution::twoSum, input `[2,7,11,15]` and `9` →
  `[0,1]`.
- Paste the erase-front loop: **O(N²)** with the warning, not O(N).
- `accumulate` + `min_element` + `max_element` with no loops: **O(N)**, not O(1).
