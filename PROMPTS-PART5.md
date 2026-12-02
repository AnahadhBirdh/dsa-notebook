# Build plan, part 5: Class 3 (Time Complexity 1)

Same routine: one prompt → wait → "Check yourself" → commit.

## Before you start (you do this, no prompt)

Unzip this kit into `dsa-notebook`, replacing the old files:
- `docs/LESSON_FORMAT.md`: adds `bracket` on number-line, and 4 new diagram types: `env-compare`,
  `power-ladder`, `pair-sum`, `loop-run` (each with its narration templates)
- `PROMPTS-PART5.md` (this file)
- `later/class-03.json`: stays in `later/` until Phase 20

Commit: `git add -A && git commit -m "Spec for Class 3"`

---

## Phase 18: env-compare, power-ladder, pair-sum, number-line bracket

```
Read docs/LESSON_FORMAT.md again: it adds number-line "bracket" and four diagram types
(env-compare, power-ladder, pair-sum, loop-run).
1. Update src/types/lesson.ts and src/lib/lessonSchema.ts for all of them and their validation
   rules (loop-run included, even though we build it in the next phase).
2. Build env-compare, power-ladder and pair-sum on the shared animation engine, with narration
   exactly as the templates say (add the template functions to src/lib/narration.ts), and the
   number-line "bracket" (with the "bracket" script key; an excluded end is drawn outside the band,
   faded).
3. Unit tests: powerLadder(2, 64) ends with "So log₂(64) = **6** …"; powerLadder(2, 10) ends with
   "2^3 = 8 < 10 < 16 = 2^4 …≈ 3"; pairSum(100) ends with "S = 100 × 101 / 2 = 5050"; pairSum("N")
   ends with "S = N(N + 1) / 2".
4. Add samples to #/dev/diagrams (use the props from later/class-03.json steps cmp-2, log-2, log-3,
   sum-1, sum-2, range-1, range-2).
Run build, lint, test. Explain how pair-sum draws "…" in the middle for big n.
```

**Check yourself**
- env-compare: the two lanes fill row by row, and the "faster" crown moves when the winner changes.
- power-ladder for 64: 2, 4, 8, 16, 32, 64 → "log₂(64) = 6". For 10: stops between 8 and 16.
- pair-sum for 100: the columns light up as 101, then 2S = 100 × 101, then S = 5050.
- range-2 ([3..7)): 7 sits outside the band, faded.

---

## Phase 19: loop-run (the loop simulator)

```
Build loop-run exactly as in docs/LESSON_FORMAT.md.
1. In src/lib/loops.ts write a pure simulator: given loops (with nested body, declaredOutside,
   updates ++ / *2 / /2 with integer division) and sample N/M, return the frames: per iteration
   for single loops, per outer iteration for nested loops, a compressed gap frame when a loop runs
   more than "compress" times, infinite-loop detection (3 more identical frames then stop), and the
   final summary counts. Add narration from the templates to src/lib/narration.ts.
2. Unit tests, from the notes:
   i=1..100 → 100; i=3..50 → 48; i=1..N with N=6 → 6; i=0; i<N with N=6 → 6;
   two loops N=4, M=3 → 4 then 3; while(i>1) i/=2 from N=16 → 4;
   for(i=0; i<N; i*=2) with N=10 → infinite; for(i=1; i<N; i*=2) with N=10 → 4, with N=8 → 3;
   nested i<=4, j<=i → inner total 10; i<=10, j<=N (N=3) → 30; i<=N, j<=N (N=3) → 9;
   i<=N, j<=i (N=4) → 10; i<=N with l declared outside, while(l<=10) (N=3) → inner total 10,
   with rounds 2 and 3 running 0 times.
3. The component: a value track per loop variable (chips, current one ringed), iteration counters,
   a value ÷ N bar for *2 and /2, the notes-style "i | …" table for nested loops (one row per outer
   value, listing the inner values and their count), the red "∞ infinite loop" stamp, and on the
   last frame the summary written into "# Outer loop / # Inner loop / # Total" in the guide style.
   codeSync highlights the check, body and update lines, and the Variables panel shows every loop
   variable plus the tested condition (e.g. "i < N : 4 < 10").
Run build, lint, test. Explain how the simulator detects an infinite loop.
```

**Check yourself**
- Halving (N = 16): the bar halves 16 → 8 → 4 → 2 → 1, and the loop stops after 4 iterations.
- `i = 0; i = i*2`: i stays 0, the narration says it never changes, then the ∞ stamp appears.
- Nested `l` outside: row 1 shows l = 1…10, rows 2 and 3 say l is already 11, so 0 times.
- `npm test` passes.

---

## Phase 20: add Class 3

1. Move `later/class-03.json` into `src/lessons/` (delete the empty `later/` folder).
2. Paste:

```
I added src/lessons/class-03.json. Run npm run check:lessons and fix any problem in the APP (not in
the lesson file; if you think the lesson file is wrong, tell me what and why instead of changing
it). Make sure: the home page lists Classes 0-3; all 29 steps of Class 3 render with no placeholder;
every animated frame has narration (the "no silent frames" test covers class-03 too); the nested
loop steps fill the Outer/Inner/Total slots only on the last frame, in the guide style. Run build,
lint, test. Check Class 3 at 375px width too.
```

**Check yourself** (open the Class 3 PDF next to the app)
- Steps 15-19 match pages 5-6 (100, 48, N, N, N + M).
- Steps 20-24 match pages 7-8 (log₂N, the ∞ loop, log₂N + 1).
- `#/lesson/class-03/1?review=1` shows 3 review flags (steps 3, 22, 25).

Commit, push, wait for Vercel **Ready**, then send me the link.
