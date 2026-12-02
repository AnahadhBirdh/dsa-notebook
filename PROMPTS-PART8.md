# Build plan, part 8: an accurate time & space complexity analyzer

Do Part 7 first (at least Phases 26-27: the sync fix and the interpreter). Then unzip this kit into
`dsa-notebook`, replacing files:
- `docs/COMPLEXITY.md`: **new**: the analyzer spec (read it fully; it is the most important file)
- `docs/PLAYGROUND.md`: its complexity section now points to COMPLEXITY.md; adds `long` (8 bytes)
- `docs/LESSON_FORMAT.md`: adds `complexity` (targets) and `problem` (tests) on code steps
- `tests/complexity-golden.json`: **new**: 52 programs with known time and auxiliary space
- `src/lessons/class-01.json`, `src/lessons/class-03.json`: same lessons + complexity targets
  (notes text unchanged)
- `CLAUDE.md`: adds the analyzer rules
- `PROMPTS-PART8.md` (this file)

Commit: `git add -A && git commit -m "Spec: complexity analyzer"`

---

## Phase 30: the golden test harness (first, so we measure everything after)

```
Read docs/COMPLEXITY.md completely, then docs/PLAYGROUND.md and the new complexity/problem fields in
docs/LESSON_FORMAT.md.
1. Update the lesson types and schema for "complexity" and "problem"; npm run check:lessons must pass.
2. Write a test harness that loads tests/complexity-golden.json and, for every case whose
   "requires" version the interpreter supports (now: v1), runs the analyzer (a stub for now that
   returns "Can't determine") and compares time and auxSpace. Rules: equal = pass; "Can't determine"
   = pass only if allowUnknown; anything else = FAIL. Print "Golden suite: X exact, Y unknown,
   Z wrong, W skipped (needs v2+)". Also add every lesson code step that has a "complexity" target as
   an extra golden case automatically.
3. Make the build fail if Z (wrong) > 0. Unknowns are allowed for now; we'll drive them to zero.
Run test and show me the summary line.
```

---

## Phase 31: Method 2, measurement with the cost model

```
Implement "Method 2: measurement" from docs/COMPLEXITY.md in src/analysis/measure.ts, using the
interpreter: counted work (loop bodies + calls + library cost model), peak auxiliary memory in bytes
with the mentor's sizes (int 4, long 8, long long 8, double 8, char 1, bool 1; arrays count × size;
recursion = deepest stack × frame bytes; parameters that are the input don't count), growing sizes,
input generators (worst of all listed), multiple size parameters (each grown separately), and the
candidate fitting with the strict acceptance rule (CV < 0.10 and a clear winner). Unit tests: the
mentor's three space examples give exactly 16 B, 56 + 4N B and 8N² + 4N + 16 B (with v2 arrays,
skip until then but keep the test marked skip); sum(N) recursion gives O(N) space.
Wire it into the golden harness (verdict = measured result, "≈" means not proven yet). Show me the
summary line.
```

---

## Phase 32: Method 1, static analysis with reasons

```
Implement "Method 1: static analysis" from docs/COMPLEXITY.md in src/analysis/static.ts: every loop
pattern listed (counted, multiplicative, square/cube bounds, while forms, nested sums with the closed
forms listed, variables not reset → sum not product, sequences, if/else, break → upper bound),
recursion → recurrence → solution (decrease-by-constant, multiple calls, Master theorem) with stack
depth, and space as a byte formula like the notes. It must produce human-readable reasoning lines
("Line 2: i doubles each round → about log₂N rounds") and return "not analysable" instead of guessing
for anything outside these patterns. Then implement the verdict table exactly ("The verdict"), and
make the golden harness use the combined verdict. Target: 0 wrong, and every v1 case exact except
the ones marked allowUnknown. Show me the summary line and any case that is not exact.
```

---

## Phase 33: the Complexity tab, targets and the correctness check

```
Build the playground's Complexity tab from docs/COMPLEXITY.md: the verdict with its confidence
wording, reasoning lines, measurement table and log chart, the space formula in bytes, predicted
times (10^5, 10^9, 10^18 at 10^8 per second), best-case note when it differs, and the "What it should
be" comparison card using the step's complexity targets (notes targets with their page; extra targets
with the Extra label). Before the comparison, run the correctness check against the reference code
(problem.reference or the notes' code) on edge cases + tests + 50 generated inputs within the
constraints, and show "✓ Same answers on X tests" or the first difference. Add a "Report a wrong
analysis" link that copies the code and verdict for us. Run build, lint, test.
```

**Check yourself** (every one of these must be exactly right)
- Class 1 step 11, unchanged → **O(N) ✓ analysed and confirmed**, space O(1), "Matches the target (notes, page 4)".
- Change the loop to `i*i<=N` but keep `c++` → **✗ different answer** (e.g. N = 16), so "fix the answer first".
- Paste the notes' countFactorsOpt into Class 1 step 11 → **O(√N)**, correct answers, "Faster than the target".
- Class 3 step 29 (`l` outside) → **O(N)**, not O(N²).
- Recursion `sum(N)` in #/playground → time **O(N)**, space **O(N)** (stack depth), like the notes.
- Write `fib` → **O(2^N)** time, **O(N)** space.
- Something weird (e.g. a loop whose variable is changed by an `if` inside) → "Can't determine exactly" with the measurement, **not a wrong answer**.

Commit, push, send me the link. I'll attack it with tricky programs before students see it.

---

## Every later version (arrays, strings, STL, pointers)

When the course reaches arrays (and later strings, STL, linked lists), I'll send a kit that adds the
language features **and** their golden cases (some are already in the suite, marked `requires`). The
rule from COMPLEXITY.md applies: a version ships only when its golden cases pass with 0 wrong.
