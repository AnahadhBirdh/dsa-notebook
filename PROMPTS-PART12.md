# Build plan, part 12: Class 6 (TLE, constraints, space complexity)

Needs Part 11 (formula language, growth-chart, v2-arrays, code-run scenarios). Do the layout fix
(code beside the animation) first if it isn't done yet.

Unzip this kit into `dsa-notebook`, replacing files:
- `docs/LESSON_FORMAT.md`: adds `space-tally`, `tle-check` and `io-box`
- `docs/COMPLEXITY.md`: two rules from Class 6: the returned variable is **output**, not auxiliary
  (maxarr: aux 4 B, total 4N + 12), and the TLE verdict words (> 10⁸ TLE, ≈ 10⁸ might fail or pass,
  < 10⁸ works); duplicate names are a reported error
- `docs/PLAYGROUND.md`: the "already declared" error and new interpreter tests
- `tests/complexity-golden.json`: 70 cases (+4 from Class 6); two new optional fields `auxBytes`
  and `totalBytes` (the byte formula must match when given)
- `later/class-06.json`: the new lesson (move it in Phase 45)
- `PROMPTS-PART12.md` (this file)

Commit: `git add -A && git commit -m "Spec + lesson for Class 6"`

---

## Phase 43: space-tally, tle-check, io-box

```
Read docs/LESSON_FORMAT.md: "space-tally", "tle-check", "io-box", and the updated animated /
computed / static type lists. Build the three diagrams using src/lib/mathExpr.ts, with narration
from the templates (no silent frames), reduced motion, 375px layout. space-tally highlights each
item's code line in the code panel beside the animation (same code panel as the other code
diagrams). Update types, schema, check:lessons (including the byte-sum validation for N = 1 … 30).
Add samples to #/dev/diagrams with the tests named in the spec. Run build, lint, test.
```

---

## Phase 44: space rules in the analyzer

```
Read docs/COMPLEXITY.md "Conventions" again (new: output is not auxiliary; TLE verdict words) and
docs/PLAYGROUND.md (the "already declared" error).
1. Space analysis: classify each variable as input (parameters), output (the returned variable or
   variables) or auxiliary. Show auxiliary as the main SC and total as a second line, with the byte
   formula like the notes, input/output in red and auxiliary in blue.
2. The Complexity tab's time line uses the TLE words for the student's N: "N = 10⁵ → 10¹⁰
   iterations ≈ 100 sec → TLE".
3. Interpreter: report a duplicate declaration in the same scope with both line numbers.
4. Golden harness: when a case has auxBytes / totalBytes, the analyzer's byte formula must equal it.
   Show me the golden summary line (70 cases, 0 wrong).
Run build, lint, test.
```

---

## Phase 45: add Class 6

1. Move `later/class-06.json` into `src/lessons/`.
2. Paste:

```
I added src/lessons/class-06.json. Run check:lessons and fix any problem in the APP (not the lesson
file; tell me if you think the lesson file is wrong). Make sure: the home page lists Class 6 after
Class 5; every step renders with no placeholder; the trick question hides its answer until the
student guesses; the code-layout e2e test passes for all Class 6 code steps; the "no silent
frames" and sync tests cover the new lesson; the golden suite has 0 wrong. Run build, lint, test,
and check the class at 375px width.
```

**Check yourself** (open the PDF next to the app)
- Step 2 (Sum4): the trace adds 5 + 2 + 7 + 1 = 15 and stops after i = 3.
- Step 3 (10⁵): the green line is flat; the Extra box explains `10^5` = 15 in C++.
- Step 5 (countfactor): the derivation ends at 5N + 3, like page 3.
- Step 7 (rule): > 10⁸ TLE, ≈ 10⁸ might fail or pass, < 10⁸ works, then the 2×10⁹ example.
- Step 8 (Try it, N = 10⁵): O(N²) is red TLE, the others pass.
- Step 10 (pSum): prints 3000000000. Step 11 (Try it, int): prints -1294967296 with a warning.
- Steps 14-16 (space): 16 B → O(1); 56 + 4N → O(N); 8N² + 4N + 16 → O(N²).
- Step 17 (maxarr): auxiliary 4 B (only i is blue), total 4N + 12.
- Step 18 (trick): guess, then Play with k = 2 → 55 inner iterations for N = 5.
- Playground: open maxarr → Complexity tab says auxiliary 4 B O(1), total 4N + 12 B.
- Review mode shows 3 flags: steps 13, 15 and 18.

Commit, push, wait for **Ready**, send me the link.
