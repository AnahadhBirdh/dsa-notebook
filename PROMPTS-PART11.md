# Build plan, part 11: Class 5 (Big O)

Needs Part 7 (interpreter), Part 8 (analyzer) and Part 10 (predict + code-run). This part adds three
new diagrams, arrays in the interpreter (v2-arrays), and the Class 5 lesson.

Unzip this kit into `dsa-notebook`, replacing files:
- `docs/LESSON_FORMAT.md`: adds the math formula language, `growth-chart`, `order-ladder`,
  `term-share`, and `scenarios` (Best case / Worst case tabs) on `code-run`
- `docs/PLAYGROUND.md`: adds **v2-arrays** (array parameters and local arrays, safe indexing, INT_MIN,
  array inputs, arrays in the Variables panel); local names hide built-ins (`int max`)
- `tests/complexity-golden.json`: 66 cases (+2 from Class 5: search worst case, max4 = O(1) trap)
- `later/class-05.json`: the new lesson (move it in Phase 42)
- `PROMPTS-PART11.md` (this file)

Commit: `git add -A && git commit -m "Spec + lesson for Class 5"`

---

## Phase 40: formula language + growth-chart, order-ladder, term-share

```
Read docs/LESSON_FORMAT.md: "Math expressions", "growth-chart", "order-ladder", "term-share", the
new validation rules, and the updated animated/computed type lists.
1. src/lib/mathExpr.ts: a small parser (no eval) with evaluate, evaluateExact (BigInt) and pretty,
   plus the shared number formatter. Unit tests: 100*log2(N) at 1024 = 1000; N^2/10 at 100 = 1000;
   fact(64) exact (90 digits); 2^64 = 18446744073709551616; pretty("N^2/10") = "N²/10";
   bad input ("N**") gives a clear error.
2. Build the three diagrams with narration from the templates (no silent frames), reduced motion,
   375px layout, and the Extra-style interactive sliders.
3. Update types, schema and check:lessons. Add samples to #/dev/diagrams, including the tests named
   in each spec (crossings 3,550 / 13,747 / 100,000 / 1.29; ladder values at N = 64; shares 50%,
   9.09%, 0.0999%).
Run build, lint, test.
```

---

## Phase 41: interpreter v2-arrays + code-run scenarios

```
Read docs/PLAYGROUND.md "v2-arrays" and the "Names" paragraph, and code-run "scenarios" in
docs/LESSON_FORMAT.md.
1. Interpreter: array parameters (by reference) and local arrays (1D, 2D, size from a variable,
   initialiser lists), indexing, INT_MIN/INT_MAX/LLONG_MIN/LLONG_MAX, local names hiding built-ins,
   and the two safety errors (unset element, index out of range). Space counting per COMPLEXITY.md.
2. Playground: array input boxes with Random / Sorted / Reverse and the length warning; arrays in
   the Variables panel (cells, read/write outline, index pointer, 2D grid); the new trace narration.
3. code-run: JSON array args, and scenarios as tabs (each tab runs its own args; last frame adds
   `say` and the loop count).
4. Golden harness: run the v2-arrays cases now (they were skipped before). The release rule holds:
   every v2-arrays case must pass with 0 wrong. Show me the golden summary line.
Run build, lint, test (including the v2-arrays tests listed in PLAYGROUND.md).
```

---

## Phase 42: add Class 5

1. Move `later/class-05.json` into `src/lessons/` (delete `later/` if empty).
2. Paste:

```
I added src/lessons/class-05.json. Run check:lessons and fix any problem in the APP (not the lesson
file; tell me if you think the lesson file is wrong). Make sure: the home page lists Class 5 after
Class 4; every step renders with no placeholder; the "graph" step has two tabs and its notes text
still says 3550; the max4 step hides its answer until the student guesses; the search step has Best
case / Worst case tabs; the "no silent frames" and sync tests cover the new lesson; the golden suite
has 0 wrong. Run build, lint, test, and check the class at 375px width.
```

**Check yourself** (open the PDF next to the app)
- Step 3 (graph): tab 1 crosses at N ≈ 3,550, like the notes; tab 2 (log₂) at 13,747.
- Step 6 (order): N = 64 gives 6, 8, 64, 384, 512, 4,096, 262,144, then 2^64, 64!, 64^64.
- Step 10 (why highest order): rows 200 / 50%, 10⁴ + 10³ / ≈ 10%, 10⁸ + 10⁵ / ≈ 0.1%, like page 4.
- Step 15 (Issue 1 conclusion): the chart crosses at exactly N = 100,000.
- Step 17 (search): Best case → 1 iteration, Worst case → 5 iterations.
- Step 18 (max4): guess, then Play → the loop stops after i = 3; the answer is 8 (not 9).
- Playground: open max4, change `i<4` to `i<N`: the Complexity tab must change from O(1) to O(N).
- Review mode shows 3 flags: steps 1, 3 and 6.

Commit, push, wait for **Ready**, send me the link.
