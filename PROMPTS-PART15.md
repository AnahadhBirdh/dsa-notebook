# Build plan, part 15: fix the complexity analyzer (correct TC and SC)

The analyzer gives wrong answers on real student programs. Example: a binary search with a `main()`
was reported "≈ O(1)" with the input array counted as auxiliary space. The causes:
1. it analysed `main` (fixed data, nothing grows) instead of `binarySearch`;
2. it only recognises N by name and loops with simple header updates, so binary search, two
   pointers and updates inside the body were "not analysable";
3. it then trusted a measurement where nothing grew ("≈ O(1)"), breaking the accuracy rule;
4. space labels ignored the input/output/auxiliary rules for the function that matters;
5. the Explain trace never stepped into `binarySearch`.

Unzip this kit into `dsa-notebook`, replacing files:
- `docs/COMPLEXITY.md`: new sections "Which code is analysed, and what N is", "More loop and
  recursion shapes", "Space: input, output, auxiliary (revised)", "Measurement must grow the right
  thing", "Release rule"
- `docs/EXPLAIN_MY_CODE.md`: programs with `main`, binary-search range picture, two new patterns
- `tests/complexity-golden-v2.json`: **35 realistic programs** (binary search iterative/recursive,
  linear search with main, bubble/selection/insertion/merge sort, two pointers, prefix sums,
  Kadane, sliding window, matrices, subarrays, fast power, recursion, helper calls, …). Each one's
  growth was **measured**: compiled with g++ with counters in every loop and function, run at growing
  N with worst-case inputs, and fitted. Each records its focus function, size input, expected time
  and auxiliary space, and the measured counts.
- `tests/measure-golden-v2.py`: the script that measured them (to add more cases later)
- `PROMPTS-PART15.md` (this file)

Commit: `git add -A && git commit -m "Analyzer v2 spec + realistic golden suite"`

---

## Phase 53: first, measure how wrong it is

```
Read docs/COMPLEXITY.md (all of it, especially the new sections) and tests/complexity-golden-v2.json.
Add the v2 suite to the golden harness: for each case check the chosen focus function, the size
input, time and auxiliary space (and input/output/aux labels). Run it on the CURRENT analyzer and
show me the table: case | expected | got | right/wrong/unknown. Don't fix anything yet; tell me
the failure groups you see.
```

Send me that table (copy-paste is fine) before going on, so I can check the diagnosis.

---

## Phase 54: focus function, size inputs, calls

```
Implement "Which code is analysed, and what N is": focus function selection (never main when an
algorithm function exists; one card per algorithm function), size-input detection by role not name
(array params, loop/index bounds, shrinking recursion args, range ends hi/r with size hi − lo + 1),
the main note, the fixed-input case, and the entry dropdown default. Add the cost of called
functions (callee complexity per call, in loops too). Playground and Explain traces step into
calls with a call stack.
Re-run all three suites and show the summary.
```

---

## Phase 55: shapes, space, measurement

```
Implement "More loop and recursion shapes" in static analysis (updates in the body and in if
branches, shrinking range / binary search loop and recursion, converging two pointers, forward-only
pointers, early return/break worst case, constant-size loops and arrays, divide and conquer with a
local range-size array). Implement the revised space rules (input / output / auxiliary for the
focus function, recursion stack, callees' peak). Measurement: run the focus function, grow its size
inputs with role-based generators (sorted arrays for shrinking-range code; missing/present keys),
measure recursion depth, and never report "≈ measured" when nothing grows.
Release rule: complexity-golden.json, complexity-golden-v2.json and explain-fixtures.json all
pass with 0 wrong. Show me the three summary lines.
```

---

## Phase 56: Explain my code with full programs

```
Read docs/EXPLAIN_MY_CODE.md "Programs with main" and the new picture/patterns. Implement them:
focus banner, "Run with: the program (main)" default, chapters per function, the range-on-array
picture for binary search, patterns binary-search and two-pointers-converge. Test with golden v2
case bs-iter-main exactly as the spec describes (2 rounds, returns 5, O(log N), aux 12 B → O(1)).
Run build, lint, test. Commit, push.
```

**Check yourself** (after Phase 56, on the live site)
- Playground: paste the binary search program. Complexity: **O(log N) ✓** for `binarySearch`,
  N = n; auxiliary **12 B (low, high, mid) → O(1)**; arr, n, target shown as input (red).
- Explain my code on the same program: "main sets up example data and calls binarySearch", the
  range picture, 2 rounds, prints 5.
- Try 3 more from the golden v2 file, e.g. merge sort (O(N log N), aux O(N)), the fixed-table
  frequency count (time O(N), aux O(1)), countPrimes with isPrime (O(N√N)).
- Paste a `main` with only a fixed loop: "The input is fixed: nothing grows", O(1).

If any answer still looks wrong, use "Report a wrong analysis" and send me the code: I'll measure it
and add it to the golden suite, so it can never break again.
