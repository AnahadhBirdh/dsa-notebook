# Build plan, part 31: Class 8 — Loops 1 (digit tricks)

Run this after Part 30. It adds lessons/class-08.json to the app.

Commit this file first: git add -A && git commit -m "Spec for Part 31"

Rules: every phase builds, lints and tests, and commits as Phase NN: …. Golden tests must not
change. Deploy only at the end of Phase 118.

## Phase 117: add Class 8 lesson

The file lessons/class-08.json is already written and committed in the project. Add it to the app:

1. Copy src/data/lessons/class-06-5.json as a reference for how lesson files are registered.
   Register class-08 in exactly the same way (lessons index, registry, nav, whatever file lists
   the available classes).
2. Run: npm test -- check:lessons check:v24
   Both must pass for class-08 before you do anything else. Fix any validator complaint before
   continuing. Do NOT change the JSON content — all numbers were verified with g++ before the
   file was written.
3. The lesson has these diagram types (all already supported): agenda; trace-table (with animated
   rows and say strings); derivation (with animated lines and say strings); code-run (view:
   "trace", with scenarios and say strings). Make sure all five diagram types render correctly on
   the class-08 steps. If a type is missing from the renderer, add it now.
4. Commit: "Phase 117: add Class 8 Loops 1 lesson"

## Phase 118: checks and deploy

1. Run the full test suite: check:lessons, check:v24, check:overflow, check:scene-fit. All must
   pass. Fix any failure before deploying.
2. Open the live preview and step through every step of Class 8 (15 steps). Check:
   - Every step has a scene (no empty scene card).
   - The 4 predict interactions (prim-quiz, cd-dryrun, rev-dryrun, std-examples) show the Guess
     first card before the answer.
   - The trace-table on cd-dryrun shows all 4 rows animating (N=6432→643→64→6→0, c=1→2→3→4).
   - The trace-table on rev-dryrun shows all 4 rows (d=2→3→4→6, r=2→23→234→2346).
   - The code-run on cd-code runs count(6432) and returns 4; count(0) returns 1.
   - The code-run on rev-code runs reverse(6432) and returns 2346.
   - The code-run on std-code runs sumTillSingle(198) and returns 9.
   - Complexity on cd-code shows O(log₁₀N) time, O(1) space.
3. Take screenshots at 1280 × 720 of: prim-extract step (trace-table with 3 rows); cd-dryrun step
   (predict card shown); cd-code step (code-run trace for N=6432); rev-dryrun step (trace-table
   with 4 rows).
4. Deploy to Vercel. Send me the screenshots and the test report.

**Check yourself**
- In the Lessons list, Class 8 appears between Class 6.5 and Class 9 (or at the end if 9 is not
  yet added).
- Clicking Class 8 opens "Loops 1 — Digit Tricks" with 4 sections and 15 steps.
- The predict on cd-dryrun asks "How many iterations does count(6432) take?" with options
  3/4/5/6. Selecting 4 marks it correct.
- The golden tests in the problem blocks pass: count(6432)=4, reverse(6432)=2346,
  sumTillSingle(198)=9, sumTillSingle(0)=0.
