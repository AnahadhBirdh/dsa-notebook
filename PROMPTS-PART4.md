# Build plan, part 4: the guide layer (step names, intros, narrated animations)

**Do Part 3 (Class 2) first if you haven't yet.** Then unzip this kit into `dsa-notebook`, replacing:
- `CLAUDE.md`: new section "The guide layer"
- `docs/LESSON_FORMAT.md`: `intro`, Narration, Narration templates, Variables panel, `say` fields
- `src/lessons/class-00.json`, `class-01.json`, `class-02.json`: same lessons, now with an intro on
  every step and narration on every hand-written animation frame (the notes text is unchanged)
- `PROMPTS-PART4.md` (this file)

If `later/class-02.json` is still there, delete it: the new one is already in `src/lessons/`.
Until Phase 15 is done, `check:lessons` will fail (new fields). That is expected.

Commit: `git add -A && git commit -m "Spec + lessons for guide layer"`

---

## Phase 15: step names, intros, narration box, Variables panel

```
Read CLAUDE.md ("The guide layer") and docs/LESSON_FORMAT.md again ("intro", "Narration",
"Variables panel", and the new say / reasons / fixSay / animation.intro fields). The three lesson
files in src/lessons were updated to use them.
1. Update src/types/lesson.ts and src/lib/lessonSchema.ts for every new field and rule. Run
   npm run check:lessons: all three lessons must pass.
2. Step names: the step timeline shows titles grouped by section (desktop: a vertical list with the
   current step highlighted; phones: a "Step 9 of 24 · Example 3 ▾" dropdown). Keep ← → keys.
3. Intro: render step.intro under the title in a "Guide" style (soft background, small compass icon,
   label "In this step"). Hidden in Notes only mode, outlined in Review mode.
4. Narration: extend the animation engine so each frame can carry narration text with **bold**
   parts, and add a NarrationBox under every animated diagram (above the controls) that is the
   aria-live region. Bold words flash in sync with the value they name in the picture. Hook up the
   data-driven sources now: derivation lines[].say, trace-table rows[].say, fixSay and footerSay,
   grouping groups[].say and legend[].say, stack frames[].caption, time-compare rows[].say,
   card-sort reasons, the per-frame "narration" override, and animation.intro on frame 1.
   Default pace: at least 1800 ms per frame.
   Also make number-line animated when it has a "script" (cumulative show keys + say per frame, items
   keyed by label so the proof builds up smoothly from one step to the next).
5. "Step by step" toggle next to the speed buttons (default ON on steps that have code): no
   autoplay; the reader presses ▶| for each frame.
6. Variables panel for diagrams with codeSync, exactly as specified (current values, the tested
   expression, flash + old value struck through on change, "—" before a variable exists).
   The data comes from the frames; computed narration comes in Phase 16.
Run build, lint, test. Explain how a frame now carries its narration and variables.
```

**Check yourself**
- Every step shows its name in the step list and an "In this step" line.
- Class 1, step 21 (N = 16 dry run): each row comes with a sentence; the last frame explains the fix.
- Class 1, step 4 (house): each room fills with a sentence saying why it goes there.
- Turn on Notes only: intros and narration disappear, diagrams still animate.

---

## Phase 16: computed narration (the code explains the loop)

```
Implement the "Narration templates" in docs/LESSON_FORMAT.md, exactly as worded.
1. Put them in pure functions in src/lib/narration.ts (one per type: factorColumns, cardSort,
   cardSortInteractive, poll, pollReveal, factorScanBrute, factorScanPairs, factorPairsTable,
   factorPairsArcs, graphFire, graphSteps, graphDistances, algoRace) that take the computed frames
   and return text with **bold** marks. A "narration" override in the lesson file always wins.
2. Make factor-columns animated (list a, list b, mark common, result) with its narration.
3. Wire narration into card-sort (sorted), factor-scan (both modes, plus the Variables panel values
   N, i, c, N % i, i*i), factor-pairs, graph-fire (all modes) and algo-race.
4. Unit tests with exact strings, at least:
   - factorScanBrute(10), check frame at i = 3:
     "Check 10 % 3: 10 ÷ 3 = 3 with remainder **1**. Not 0, so 3 is not a factor. Nothing changes."
   - factorScanBrute(10), last frame:
     "return c → **4**. 10 has 4 factors, and the loop ran 10 times: N iterations."
   - factorScanPairs(36), stop frame:
     "Next, i = 7: 7×7 = 49 > 36, so the loop stops. Every number above √36 has already been counted as a partner."
   - factorScanPairs(36), the i = 6 check frame says the partner is the same number.
   - graphFire on Example 3 contains an update frame where b5 changes 45 → 37 and one 37 → 30.
   - graphSteps on Example 3, round 2 blasts b4 (5).
   - "No silent frames": a test loads every lesson in src/lessons, builds the frames of every
     animated or interactive diagram, and fails if any frame's narration is empty.
Run build, lint, test. Then show me (paste) the full narration for Class 1 step 11 (N = 10), so I
can check it reads well.
```

**Check yourself**
- Class 1, step 11 (code, N = 10): press ▶| repeatedly. Each press: one line highlighted, the
  Variables panel changes, and the narration says what the line just did ("Check 10 % 3: … remainder 1 …").
- Class 1, step 20 (N = 36): at i = 6, the narration says the partner is the same number and c goes up by 1.
- Class 2, step 6 (Example 3, fire): the narration explains each update ("45 → 37", "37 → 30").
- Class 0, step 6 (gcd(18, 24)): factors appear column by column, then "gcd(18, 24) = 6".
- Class 0, steps 13-17 (the proof): the number line builds up piece by piece, each piece explained.
- Class 0, step 3 and 18: the poll says what you picked, then whether you were right.
- Class 1, step 2: press Check on the ATM cards; the narration says how many are in the right place.

---

## Phase 17: polish and review

```
Go through all 70 steps of Classes 0-2 on desktop and at 375px width. Fix any layout problem caused
by the new step list, intros, narration boxes or Variables panel (nothing may overlap; the diagram,
narration and controls must fit together on a phone without scrolling inside the diagram card).
Make sure Review mode outlines intros, narration and Extra content. Run build, lint, test,
check:lessons.
```

Commit, push, wait for Vercel **Ready**, and send me the link. I'll go through the narration
frame by frame.
