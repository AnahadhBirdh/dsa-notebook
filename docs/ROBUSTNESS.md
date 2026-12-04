# Analyzer robustness (spec)

Goal: the complexity analyzer is **right on every kind of code students actually write**, in any
writing style, and **never confidently wrong** on anything else. Fixing programs one at a time is not
enough; this part tests whole families of code.

No program can find the complexity of every possible code (a proven limit), so every verdict has a
**kind**, and only "exact" and "worst case" may be shown as plain facts.

## Verdict kinds (shown next to every Big O)

| kind | meaning | example | label |
|---|---|---|---|
| `exact` | the growth for every input of size N | bubble sort without early exit: O(N²) | "O(N²)" |
| `worst case` | some input of every size reaches it; others can be faster | linear search (k missing), insertion sort (reverse sorted), quick sort with last pivot (sorted input) | "O(N) worst case" + the best/average line when known |
| `upper bound` | proven not to be bigger, but usually smaller | trial-division prime count with break: O(N√N) | "O(N√N), upper bound: early exits make it faster on most inputs" |
| `average` (v4) | the bound rests on hashing: unordered_map / unordered_set operations are O(1) on average, O(size) when many keys collide | Two Sum with unordered_map | "O(N) average; O(N²) worst case if many hash collisions" |
| `cannot determine` | no proof and no clear measurement | anything outside the known shapes | "Can't determine exactly" + measurements |

Rules:
- Static analysis decides the kind. Measurement can confirm, or reveal disagreement.
- **Safety net:** if static analysis says `exact` or `worst case` and the measurement fits a
  *different* class clearly, show "Can't determine: my two checks disagree (reading the code says
  O(f), running it looks like O(g))", file it as an analyzer bug, and add a "Report" button. Never
  pick one silently.
- An `upper bound` is never shown as the target-comparison winner ("faster than target") without the
  word "upper bound".

## Test suites (release rule: all at 0 wrong)

| file | what | how the answers were made |
|---|---|---|
| complexity-golden.json | 70 short functions | written + measured earlier |
| complexity-golden-v2.json | 37 realistic programs | compiled with g++, counters in every loop/call, measured at growing N, fitted |
| **complexity-golden-v3.json** | **29 more classic algorithms**: rotate (reversal / naive), leaders, equilibrium, second largest, Boyer-Moore, move zeros, remove duplicates, Dutch flag, counting sort, spiral, rotate 90°, sum of digits, Euclid gcd, fast power, Hanoi, subsets, lower bound, integer sqrt, peak element, first occurrence, inversions, quick sort, recursive max, star pattern, prime count, doubling inner loop, two counters, do-while | same measurement; all 29 fit their expected class |
| **complexity-variants.json** | **style variants** of every v2 and v3 program: re-formatted, no braces, Allman braces, `++i`, `i += 1`, `i = i + 1`, `for` → `while`, loop variable declared outside, renamed variables, base case as early return ↔ as guard, and 3 combinations | each variant compiled with g++ and printed **exactly the same results** as the original for N = 5, 16, 33 → same algorithm; must get the same focus, time and aux as the original (`of`) |
| **complexity-fuzz.json** | **300 random loop programs** (1-3 nested loops, sequential loops, bounds N, N/2, outer variable, i*i, constants; updates ++, += c, *= 2, /= 2, += outer; variables declared outside (never reset); breaks) | each compiled with g++ and measured at N = 16 … 4096; kept only when one class fits clearly; that class is the truth |
| explain-fixtures.json | 14 Explain programs | g++ |

Scoring:
- golden, v2, v3, variants: the answer must equal the expected time and aux, and the kind must
  match where the case has `verdictKind`.
- **fuzz**: the answer must be the measured class, or `cannot determine`, or an `upper bound` that is
  **not smaller** than the measured class. A different `exact`/`worst case` class is a failure. The
  harness prints: "Fuzz: 300 — exact right 271, upper bound 12, unknown 17, wrong 0".
- New classes the analyzer must know because the fuzzer produces them: O((log N)²), O(N² log N),
  O(N√N), O(√N).

## How to add a case when someone reports a wrong analysis

1. "Report a wrong analysis" opens a pre-filled report (code, the app's answer, what the student
   expected) that the student can copy or send; no code is uploaded without the student's consent.
2. The kit author measures the code with `tests/measure-golden.py` (the g++ harness), adds it to v2/v3
   with its measured data, and regenerates variants (`tests/make-variants.py`).
3. The fix must make the whole family pass (all variants), not only the one program.

## Unsupported features: still useful, never confusing (fixes kept from Part 15)

- Detect unsupported headers/types up front (string, stack, queue, priority_queue, deque, struct,
  pointers…; the STL of v4 runs since Part 18) and say: "`unordered_set` isn't supported in the
  playground yet: it comes with v4 (STL). I can't run or animate this code, but here is what I can
  tell from reading it." Never a parser message like "`int` can't be used here".
- Still show the code map and a static time/space estimate from the cost model, labelled "from reading
  the code only, not run". Example (findDuplicates with unordered_set): time "O(N) average (O(N²)
  worst case with many hash collisions)", extra space "O(N): seen can hold all N values".
- On any code change or error, clear the previous explanation, complexity card, trace and banner
  (stale "main calls binarySearch" bug).
- Fixed-size limit wording: "This answer holds only for arrays of up to 100 elements (the size of
  temp)." Same style for any fixed limit.
- C versions of the two newest v2 cases (merge-sort-guarded-fixed-temp, rec-guarded-print) are in
  `tests/complexity-golden-c-extra.json` (for the C front end from Part 16).
