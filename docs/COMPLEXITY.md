# Time & space complexity analyzer (spec)

When a student runs code in the playground (their own or an edited copy of the notes' code), the app
tells them, **accurately and with reasons**:
1. **Time complexity** (worst case, Big-O) and **space complexity** (auxiliary and total, using the
   mentor's definitions);
2. whether the answers are **still correct** compared with the notes' code;
3. **what it should be**: the target complexity for that problem, and how far their version is from it.

This replaces the "Estimated time complexity" section of PLAYGROUND.md.

## The accuracy rule (most important)

> **Never show a confident wrong answer.** If the analyzer is not sure, it says so ("Can't determine
> exactly: …") and shows what it measured.

No program can find the complexity of every possible piece of code (this is a proven limit of computer
science). So the analyzer must be **exact for every pattern the course teaches**, check itself in **two
independent ways**, and be honest about everything else. The golden test suite (`tests/complexity-golden.json`)
is the referee: **zero wrong confident verdicts** is a release requirement.

## Conventions (from the mentor's notes; do not change)

- **Big-O is the worst case**, with constants and smaller terms dropped (e.g. 8N² + 4N + 16 → O(N²)).
  When best/average differ a lot from worst, say so as an extra line ("On already sorted input: O(N)").
- **Space** (Class 6 notes):
  - **Total space** = input + output + extra space.
  - **Auxiliary space** = extra space used by the algorithm. **This is the main "SC" shown.**
  - Sizes: `int` 4 B, `long` 8 B, `long long` 8 B, `double` 8 B, `char` 1 B, `bool` 1 B;
    arrays = count × size (e.g. `int arr[N]` → 4N B, `long d[N][N]` → 8N² B). Parameters that are the
    input (e.g. the array passed in) are input space, not auxiliary.
  - **Output is not auxiliary** (Class 6, page 6): the variable the function **returns** (e.g. `max` in
    `maxarr`) is output space. `maxarr(int ar[], int N)` → auxiliary = `i` only = **4 B → O(1)**;
    total = 4N (ar) + 4 (N) + 4 (max) + 4 (i) = **4N + 12 B**. Show both, labelled like the notes
    (input/output in red, auxiliary in blue). If the returned value is an expression or several
    variables are returned on different paths, count them all as output.
  - Two declarations with the same name in one scope (the notes' `int ar[10]; … int ar[N];`) are a
    compile error in C++: the playground reports it ("Line 5: `ar` is already declared on line 2"),
    the analyzer does not guess.
  - The notes' worked example must come out exactly: `int x; int y; long z;` → 16 B → O(1);
    `+ int arr[10]; int arr[N];` → 56 + 4N B → O(N); `+ long d[N][N];` → 8N² + 4N + 16 B → O(N²).
  - **Recursion** (Recursion notes): function calls are stored in the stack; the **maximum stack size**
    during the program is the space used by recursion. `sum(N)` → TC O(N), SC O(N).
- Time is shown with the course's rule of thumb: **10^8 iterations ≈ 1 second** (Class 1; derived in
  Class 6: 1 GHz = 10⁹ instructions/sec, about 10 instructions per iteration), e.g. "N = 10^9 → about
  10 sec". With a time limit of 1 sec: > 10⁸ iterations → "TLE", ≈ 10⁸ → "might fail or pass",
  < 10⁸ → "works" (Class 6, page 3).

## Which code is analysed, and what N is (analyzer v2: fixes)

These rules come first. Getting them wrong produced confident wrong answers (a student's binary
search with a `main()` was reported "≈ O(1)", with its input array counted as auxiliary space).

1. **Analyse algorithm functions, not `main`.** Find every function except `main`. The headline
   verdict is for the **focus function**:
   - the function the student picked in the entry dropdown, unless it is `main`;
   - otherwise the function that `main` calls (directly or through others) that has a **size
     input**; if several, show one verdict card per function, focus = the first one `main` calls.
   - The entry dropdown defaults to that focus function, never to `main` when another exists.
   - `main` itself gets a one-line note: "`main` only sets up fixed example data (n = 8) and calls
     `binarySearch`. Its own time is constant; the complexity that matters is `binarySearch`'s."
   - A program whose only function is `main` with fixed data (no input): verdict **O(1)** with the
     reason "The input is fixed: nothing grows, so there is no N." Never a measured guess.
2. **Find the size input(s).** For the focus function, a parameter is a size input if it is
   - an array parameter (its length is the size), or
   - an int parameter used as a loop bound, an array index bound, a recursion argument that shrinks
     (`n-1`, `n/2`), or the upper end of a range (`hi`, `r`, `high`), whatever its name (`n`, `N`,
     `size`, `len`, `hi`, `r`, …).
   Name the size in the verdict: "N = n (the number of elements in arr)". For a range (`lo`, `hi`)
   the size is `hi − lo + 1`. Two independent sizes (`n`, `m`) stay two letters: O(N + M), O(N·M).
   A parameter that is only a value (`target`, `k`, `a` in power) is not a size.
3. **Called functions cost what they cost.** A call inside a loop adds the callee's complexity (as a
   function of its own arguments) per iteration: `countPrimes` calling `isPrime(i)` (√i) inside a
   loop to N → O(N√N). Library calls use the cost-model table. The Explain trace and the playground
   trace **step into** called functions (call stack shown), so the animation covers the algorithm,
   not just `main`.

## More loop and recursion shapes (static analysis must handle all of these)

Each has golden cases in `tests/complexity-golden-v2.json`, where every program's growth was
measured with g++.
- **Update in the body, not the header**: `while(i < n){ …; i += 2; }`, `while(n > 0){ …; n /= 10; }`
  (the parameter itself is changed), updates inside `if` branches when every branch moves forward
  or the loop exits.
- **Shrinking range (binary search)**: a loop `while(lo <= hi)` (or `lo < hi`) with `mid` computed
  from lo and hi, where every branch either returns/breaks or sets `lo = mid + 1` / `hi = mid − 1`
  (or `lo = mid` / `hi = mid` with `lo < hi`): the range halves → **O(log N)**. Same for the
  recursive form (calls with `(mid+1, hi)` or `(lo, mid−1)`) → time O(log N), stack O(log N).
- **Two pointers that only move towards each other** (`i++` / `j--`, while `i < j`): together at most
  N moves → **O(N)**, even when the moves are inside `if` / `else`.
- **Several pointers that only move forward** (merging two arrays, `while(i<n && j<m)` then the
  leftovers): O(N + M).
- **Early return / break**: the static answer is the worst case where the exit never happens
  (search for a missing key, a palindrome, all-distinct, already sorted). It is an exact worst case,
  not just an upper bound, when such an input exists for every N; mark it "worst case".
  A `break` that depends on the loop variables (`if(j == i) break;`) changes the count: here the
  inner loop runs i + 1 times → still O(N²) (golden `break-triangle`).
- **Constant-size work**: loops to a number and arrays of fixed size (`int cnt[1001]`) are O(1) in
  time/space, however big the number (golden `freq-fixed-table`: time O(N), aux O(1)).
- **Divide and conquer with a local array of the range size** (merge sort's `int tmp[r - l + 1]`):
  time O(N log N); aux = largest live array (N) + stack (log N) → O(N).
- **The same on a vector** (`mergeSort(vector<int>& a, int l, int r)`, main passes `a.size() - 1`;
  merge fills `vector<int> temp` with `push_back`; golden `merge-sort-vector` in v4):
  - a vector worked on as a range (lo, hi) whose `.size()` the function never reads has hi + 1
    elements: ONE size (r), grown with the vector (N values, l = 0, r = N − 1), never two;
  - `push_back` inside a loop counted by the "pointers only move forward" rule (and the leftover
    loops) adds one element **per round** (the loop's rounds × 1), so merge's temp is N, not 3;
  - a helper with its own containers is sized with the caller's values for the space (merge(…) =
    4N + 32 B), so aux = largest temp (N) + stack frames (log₂N + 1) → O(N);
  - "How we know" shows the recurrence and the recursion tree ("level k has 2^k calls on N/2^k
    elements … N per level; log₂N + 1 levels → N × (log₂N + 1) → O(N log N)"; the leaves or the top
    call dominate when a ≠ b^d; no tree text when f(N) has a log factor);
  - the Playground's "Iterations it really ran" runs the ANALYSED function (not main's fixed data),
    and "How we know" adds steps ÷ the curve at N = 8, 16, …, 1024: merge sort gives exactly 2.00
    at every N (loop bodies = 2·N·log₂N), the same as g++ (Apple clang 17); stack depth log₂N + 1,
    largest temp N.

## Space: input, output, auxiliary (revised)

For the focus function (Class 6 rules, applied correctly):
- **Input** (red): all parameters, including arrays passed in (4N B for `int arr[]` of size n),
  sizes and values (`n`, `target`).
- **Output** (red, tagged output): the returned variable(s), and array parameters the function only
  writes into (e.g. `pf[]` in buildPrefix, `out[]` in mergeTwo).
- **Auxiliary** (blue): everything the function creates (locals, local arrays, `new`), plus the
  recursion stack (max depth × frame size), plus the auxiliary space of called functions at their
  peak.
- Variables of `main` are never shown as the focus function's auxiliary space.
- Binary search (the student's program): input arr 4N + n 4 + target 4; auxiliary low, high, mid =
  12 B → **O(1)**; total 4N + 24 B → O(N).

## Measurement must grow the right thing

- Measurement runs the **focus function**, growing its size input(s) with the generators, never
  `main` (whose data is fixed). If no input can grow, there is nothing to measure: say so.
- Generators by role: arrays get `random`, `sorted`, `reverse`, `equal`, `distinct`; a key/target
  value gets `missing` and `present`. A binary-search shape (shrinking range comparing `arr[mid]`)
  gets **sorted arrays**; the worst case is the maximum over all generator combinations.
- Recursion depth is measured too, for the stack part of space.
- The verdict table is unchanged, with one addition: if the measured function has no growing input,
  the row "not analysable + measured" is **not allowed**: the result is "Can't determine: the input
  doesn't grow" with the reason, never "≈ O(1) measured".

## How tight the time answer is (the verdict's `bound`)

Every time verdict carries `bound`: **exact** | **worst case** | **upper bound**.
- **exact**: no early exit decides the count (bubble sort: N(N−1)/2 comparisons for every input).
- **worst case**: an early exit can make it faster, but a worst-case input really reaches the growth
  (a missing key, an all-distinct array, already-sorted input), confirmed by running those inputs:
  "O(N) worst case ✓".
- **upper bound**: the code can't need more, but no input was seen reaching it: "O(N√N), upper bound:
  early exits can make it faster on most inputs" (countPrimes with isPrime's early return).
Golden v2 checks it (helper-call → upper bound, linear-search-main → worst case, bubble-sort → exact).

## Skipped golden cases

A golden case may be skipped only when it needs an interpreter version not built yet (v3-strings,
v5-pointers; v4-stl is built since Part 18, so its cases run). A lesson step whose notes' code is not valid C++ as written still runs and
is judged on what the code really does (an infinite loop, a compile error), never skipped.

## Release rule (all three must pass with 0 wrong)

1. `tests/complexity-golden.json` (70 cases, short functions);
2. `tests/complexity-golden-v2.json` (35 realistic programs with `main`, helpers, sorting,
   searching, two pointers, prefix sums, recursion; each with measured growth);
3. `tests/explain-fixtures.json` (14 programs).
For v2 cases, also check: the focus function chosen equals `focus`; the size input equals `size`;
time equals `time`; auxiliary equals `aux`; the input/output/auxiliary labels of each variable follow
the rules above. A case with `allowUnknownMeasurement` must still get its answer from static
analysis.

## Method 1: static analysis (the "why")

Works on the program's syntax tree, gives a symbolic answer and the **reasoning lines** shown to the
student. It handles exactly these patterns (each must have golden tests):

Loops
- Counted loop `for(i = a; i < / <= B; i += c)` (or `-=` towards a bound): about (B − a)/c iterations;
  B may be N, N/2, a constant, or an outer variable.
- Multiplicative: `i *= k` / `i = i*k` up to B, or `i /= k` / `i = i/k` down to a constant: log_k B.
- Square / cube bounds: `i*i <= N` → √N; `i*i*i <= N` → ∛N.
- `while` loops of the same shapes, including `while(N > 0) N /= 10` (digits: log₁₀ N).
- Nested loops: the inner count is summed over the outer values, using known sums:
  Σ1 = N, Σi = N(N+1)/2, Σi² ≈ N³/3, Σ log i ≈ N log N, Σ N/i ≈ N log N (harmonic),
  doubling outer with inner up to i: 1 + 2 + 4 + … + N ≈ 2N (geometric).
- **Variables not reset by the inner loop** (declared outside, like `l` in Class 3, or two pointers):
  the inner loop's total over the whole run is bounded by its range → **sum, not product**.
- Sequential code: add, keep the biggest term. `if / else`: the more expensive branch.
- Two bounds on different sizes (`i<=a && i<=b`): the loop runs **min(a, b)** times → O(min(a, b)).
  Measurement checks it by growing a and b together (growing one alone is capped by the other).
- `break` / early `return`: the static answer is an **upper bound**; mark it "upper bound" so the
  verdict logic can combine it with measurement.
- Anything else (loop variable changed inside the body in other ways, conditions on data, calls in
  conditions…): **"not analysable statically"**, never guessed.

Recursion
- Read the calls a function makes to itself and turn them into a recurrence:
  `T(n) = a·T(n − c) + f(n)` or `T(n) = a·T(n / b) + f(n)`, where f(n) is the non-recursive work
  (using the loop rules above).
- Solve: decrease-by-constant with a = 1 → n·f(n) (e.g. sum(N) → O(N)); with a ≥ 2 → O(a^(n/c))
  (fib → O(2^N), 4 calls → O(4^N)); divide-and-conquer → Master theorem (2T(n/2) + 1 → O(N),
  2T(n/2) + N → O(N log N), T(n/2) + 1 → O(log N)).
- Stack depth (for SC): n/c for decrease-by-c, log_b n for divide-by-b, times the frame size.
- Memoised recursion or anything else → "not analysable statically".

Space
- Sum the sizes of all variables and arrays alive at the same time (biggest moment), with sizes
  that depend on N kept symbolic; add recursion depth × frame. Report the byte formula **and** the
  Big-O, like the notes ("8N² + 4N + 16 B → O(N²)").

Library calls (cost model; used by both methods; extend it with every new feature):
| Call | Time | Extra space |
|---|---|---|
| `sort(a, a+n)` / `sort(v.begin(), v.end())` | n log n | log n |
| `binary_search`, `lower_bound`, `upper_bound` | log n | 1 |
| `reverse`, `fill`, `count`, `find`, `accumulate`, `max_element`, `min_element` | n | 1 |
| `v.push_back`, `pop_back`, `back`, `[]`, `size` | 1 (push_back amortised) | grows the vector |
| `v.insert(pos, x)`, `v.erase(pos)` | the elements after pos (they shift) | – |
| copy of a vector / map / set (a by-value parameter, `auto v2 = v`) | its size | its size |
| constructing a container from a range | n (set / map: n log n) | n |
| iterating a container (range-for) | its size | – |
| `unordered_map` / `unordered_set`: insert, find, count, erase, `[]` | 1 average (n worst) | 1 per element |
| `map` / `set`: insert, find, count, erase, `[]`, `lower_bound`, `upper_bound` | log n | 1 per element |
| `s + t` (string concatenation creating a new string) | length of result | length of result |
| `s += c`, `s.push_back(c)` | 1 (amortised) | grows the string |
| `s.substr(i, k)` | k | k |
| `sqrt`, `abs`, `min`, `max`, `pow` | 1 | 1 |

v4 (docs/STL_V4.md): code whose bound rests on hashing gets the verdict kind **average** with its
worst-case line ("O(N) average; O(N²) worst case if many hash collisions"); when another part is
bigger (sorting the counted pairs), the answer does not rest on hashing and is not marked average.
A returned container is output, not auxiliary; a by-value container parameter is auxiliary (and
kept in every frame of a recursion); a container that drops the element leaving a window
(`m.erase(a[i - k])`) holds at most K keys. The v4 golden suite (tests/complexity-golden-v4.json)
is part of the release rule.

## Method 2: measurement (the "check")

Runs the code (in the Web Worker) at growing sizes and **counts work with the cost model**:
every loop-body execution and function call counts 1, and each library call adds its modelled cost
(so `sort` of n elements counts n·log₂n, not 1). Peak auxiliary memory is tracked in bytes with the
sizes above (local variables, arrays/vectors/strings created by the code, and the deepest recursion
stack × frame bytes).

- Sizes: N = 8, 16, 32, … doubling while a run stays under 2,000,000 counted steps (at least 6 sizes;
  for suspected exponential code, N = 1 … 24).
- **Inputs:** for array/string problems, the step's `problem.inputs` says how to build inputs of size
  N (see LESSON_FORMAT.md). Every generator listed is run (e.g. random, sorted, reverse-sorted, all
  equal), and the **largest** work at each size is used: that is the measured worst case. Without
  `problem.inputs`, defaults: integers → N itself; arrays → random values in [1, 1000].
- Fit time and space separately against: 1, log N, ∛N, √N, N, N log N, N√N, N², N² log N, N³, 2^N,
  4^N, N!. For each candidate, take work / f(N) over the 4 largest sizes; the best candidate has the
  smallest coefficient of variation (CV). Accept only if CV < 0.10 **and** the second-best candidate's
  CV is at least 2× larger (clear winner). Otherwise "measurement inconclusive".

### More than one size (N and M)

When the code has several size parameters (e.g. `fun(int N, int M)`), measure each one growing while
the others stay fixed, then combine: independent loops add (**O(N + M)**), nested ones multiply
(**O(N × M)**). Static analysis keeps both letters too. Never collapse N and M into one letter.

## The verdict (combining both)

| Static | Measured | Shown to the student |
|---|---|---|
| O(f) exact | ≈ O(f) | **O(f) ✓** "analysed and confirmed by running" |
| O(f) exact | inconclusive / too slow to measure | **O(f)** "analysed (couldn't confirm by running)" |
| upper bound O(f) | ≈ O(g), g ≤ f | **O(f) worst case**; "on these inputs it behaved like O(g)" |
| not analysable | ≈ O(g) | **≈ O(g)** "measured, not proven", plus why static analysis couldn't decide |
| not analysable | inconclusive | **Can't determine exactly** + the measurement table |
| O(f) exact | ≈ O(g), g ≠ f | **Can't determine exactly**: show both, and file it as an analyzer bug (console + a "Report" button) |

Always shown with the verdict:
- the reasoning lines from static analysis (e.g. "Line 2: i doubles each round → about log₂N rounds";
  "Line 4: inner loop runs i times → 1 + 2 + … + N = N(N+1)/2 → O(N²)");
- the measurement table (N | work | memory) and a small log-scale chart with the fitted curve;
- the space formula in bytes, like the notes;
- predicted time for N = 10^5, 10^9 and 10^18 at 10^8 iterations/sec (when the formula allows).

## "What it should be": targets and correctness

A code step can say what complexity it is expected to have (see `complexity` and `problem` in
LESSON_FORMAT.md). Then the playground shows a comparison card:

> **Your code:** Time **O(N)** · Space **O(1)**
> **Target for this problem:** Time **O(√N)** · Space **O(1)** *(from the notes, Class 1 page 6)*
> ⚠️ Slower than the target. For N = 10^18: yours ≈ 317 years, target ≈ 10 sec.

- Targets come from the notes when the notes state them (`source: "notes"` with a page). Targets
  written by us are labelled Extra. Never invent a target that is not in the lesson file.
- Verdict words: "Matches the target ✓", "Faster than the target 🎉" (re-check correctness!),
  "Slower than the target ⚠️", "Uses more space than the target ⚠️".
- **Correctness check first:** before praising speed, run the student's code and the step's reference
  code (the notes' code, or `problem.reference`) on the same tests (`problem.tests`, plus 50
  generated inputs within the problem's constraints, plus edge cases: smallest N, perfect squares,
  powers of two). Show "✓ Same answers as the notes' code on 58 tests" or
  "✗ Different answer for N = 16: yours 6, expected 5". If answers differ, the complexity card says
  "Fix the answer first: a fast wrong answer isn't a solution."

## Growing with the course

The interpreter and analyzer grow in versions, each **before** the classes that need it:
| Version | Adds | Needed from |
|---|---|---|
| v1 | scalars, loops, functions, recursion | now (Classes 1-9, recursion) |
| v2 | arrays (1D, 2D), `vector` | Array basics / Arrays / 2D matrix classes |
| v3 | `char`, `string` | Strings classes |
| v4 | `sort`, `pair`, `unordered_map/set`, `map/set`, other STL from the cost model | Sorting, Hashing classes |
| v5 | `struct`, pointers, `new` / `delete` (linked lists, trees) | Linked list classes |

Rules for every version: its features get interpreter tests **and** golden complexity tests (time and
space) before release; every code block in every lesson must run in the playground, or that step's
"Try it" button says "coming soon" instead of failing; the cost-model table above is extended for
every new library call.

## The golden test suite

`tests/complexity-golden.json` lists programs with their known time and auxiliary space. A test
passes if the verdict equals the expected answer, **or** is "Can't determine" when the entry allows
it (`allowUnknown: true`). A confident wrong verdict fails the build. Every code block in the lessons
that has a `complexity` target is added to the suite automatically. Report the suite's score in the
test output ("Golden suite: 52/52 exact, 0 unknown, 0 wrong").
