# Build plan, parts 24–26 in one go: home showcase, UI v2.4, v2.4 in every class

Run this after Part 23 (Phases 86–91). It contains Phases 92–103, in this order:
- **Part 24 (Phases 92–94):** the home page hero box plays five animations in turn, each with
  Notes / Code / Plain views.
- **Part 25 (Phases 95–99):** text never leaves its box (2^N, answer options), the new step panel,
  the big scene, and the nested-rows 3D scene.
- **Part 26 (Phases 100–103):** the v2.4 layout and big scenes for every step of every class, plus
  the checks and the writing rules for future classes.

Unzip this kit into `dsa-notebook`, replacing files:
- `docs/HOME_V2_3.md`, `docs/home-showcase.json` (move it next to the other content JSON),
  `docs/UI_V2_4.md`, `docs/UI_V2_4_ALL.md`, `docs/AUTHORING_V2_4.md` (all new). Read each file when
  its phase tells you to. For the lesson screen, UI_V2_4_ALL.md wins over UI_V2_4.md, which wins
  over the earlier UI files.
- `design/home-v2-3.dc.html`, `design/lesson-screen-v2-4.dc.html`: design sources (they need the
  design canvas; never open them directly and never import them)
- `design/screenshots/` (home box, 15 pictures) and `design/screenshots-v2-4/` (lesson screen): how
  it must look
- `design/bugs-v2-3/`: the student's screenshots of the bugs Part 25 fixes
- `PROMPTS-PART24-26.md` (this file)

Commit: `git add -A && git commit -m "Spec for home showcase and UI v2.4 everywhere"`

Rules for the whole run:
- Every phase: build, lint, test. Existing golden tests must not change.
- Do the phases in order. Commit after each phase (`Phase NN: …`).
- **Stop and wait for me at the end of Phase 98** (the content diff must be reviewed first).
  Everything else runs straight through.
- Deploy **only once**, at the end of Phase 103.
- Part 24's home showcase keeps its small grid-fill scene for nested loops. The lesson pages use
  the nested-rows scene from Part 25.

---

# Part 24: home showcase

## Phase 92: showcase shell, rotation and notes views

```
Read docs/HOME_V2_3.md sections 1, 3 and 4, and look at every picture in design/screenshots/. In the home hero,
replace the single tray card with the showcase card: the tab row from home-showcase.json, the
pause/play button, the title row, the notes panel with the Notes | Code | Plain switch
(remembered in localStorage dsa-notebook:home-notes-view:v1), the animation area and the speech
bubble with "Open lesson →". Put the Phase 91 tray in as scene 1 (auto-steps through the four
algorithms at N = 10⁵; touching its controls turns auto-play off). Rotation runs on an 800ms beat
with per-scene beat counts. It pauses when the tab is hidden or the hero is off-screen, and
reduced motion turns auto-play off and adds beat step buttons. Notes view: load the mentor's real
note lines from each scene's lesson step. Where the step is null, find the matching step using
stepHint, write its id into home-showcase.json and list your choices in the report. Use
fallbackNotes only if nothing matches, labelled "SUMMARY (EXTRA)". Left column 420px and heading
56px, as in the design. Layouts under 1100px and under 720px as specified.
Test: the tabs switch scenes, the progress bar fills, pause freezes the beat, and the view switch
persists after a reload. No layout shift between scenes: the card height is fixed by the tallest
scene.
```

---

## Phase 93: the four new scenes

```
Read docs/HOME_V2_3.md section 2. Build scenes 2–5 in the Learn mode scene engine, not as home-only
code:
- Loop: reuse loop-machine (i from 1 to 8, isometric tiles, i cube, counter, 9 <= 8 ✗).
- Halving: a new kind halving-rows (N = 16 → 1, one row per beat, counter of halvings).
- Nested loops: a new kind grid-fill (N × N cells, i,j labels, counter, ends at N²).
- Call stack: reuse the memory / call-stack boxes (push and pop, a green box when a function
  returns, depth counter). If Class 6.5 has its own call-stack example, use that code and those
  beats; otherwise use the square/area example, marked Extra (codeIsExtra).
Every beat has its bubble sentence and its active code line, so the Code view highlight follows
the animation. Add the two new kinds to LEARN_MODE.md, plus golden tests in tests/scene-golden.json
(beat count, final counter value and final say text for each). Reduced motion shows the final beat.
```

---

## Phase 94: check the home page

```
Run axe on the home page (0 errors), check that the pause control is reachable by keyboard, and
step through every scene with the keyboard (←/→ on the tabs, Space on pause). Take screenshots of
the home hero at 1440px for all five scenes in each of the three notes views (15 shots), plus
375px with the notes under the animation. Put each one side by side with the matching picture in design/screenshots/.
Confirm that everything below the hero still matches Phase 91. Do not deploy yet. Send me the
report: which lesson steps each scene's notes come from, the screenshots and anything you could
not match.
```

---

# Part 25: UI v2.4 (no overflow, clear step panel, big scene)

## Phase 95: MathText and the overflow check

```
Read docs/UI_V2_4.md section 1 and look at design/bugs-v2-3/. Make one MathText component that
renders ^, ^( ), _, log2 and so on as a single inline span with inline sup/sub (0.72em,
line-height 0). Use it for all content text (titles, intros, notes, options, answers, the bubble,
up next, the map card, practice). Make sure no flex or grid container has bare text or sup as
direct children. Rebuild the option cards as a full-width vertical list with the grid
28px | minmax(0,1fr) | auto and the result label in the third column. Add check:overflow as
specified (all steps, practice and home, at 3 sizes, before and after answering) and fix
everything it finds until it reports 0. Show me Class 4 hw2, hw3 and hw4 options before and after
answering, at 1440 and 375px.
```

---

## Phase 96: the new step panel

```
Read docs/UI_V2_4.md section 2 and look at design/screenshots-v2-4/. Rebuild the step panel in this
order: header (step, tag, three icon buttons, title, intro), From the notes (a ruled Caveat card
with one line per notes item; app comments in plain muted text under it), Guess first (moved from
the stage into the panel), Why (unlocked by a guess: numbered points with a bold lead, the green
Check box, complexity chips with Extra), callouts for extra items by kind, and the fixed footer.
Keep everything that already works (bookmark, review, my notes, Next always visible). Screenshot
Class 4 hw1 before and after guessing, next to the design pictures.
```

---

## Phase 97: the big stage and the nested-rows scene

```
Read docs/UI_V2_4.md sections 3 and 4. Lay out the stage as: title row with the Scene | Table
switch, the scene card (bubble bar on top with Play/Pause and ‹ beat ›, the full-width scene with
"How to read it", the three counter tiles), and under it Code plus Variables / This row in two
columns. Build the nested-rows scene kind in the Learn mode scene engine (isometric floor, i tiles,
cubes with the inner value, beats row / cube / end / done, codeSync, limits, reduced motion) and
use it for every two-level loop-run and every code-run with view "iterations"; the old table stays
under Table. Add the 7 golden tests from the table in section 3. Check: at 1440 × 900 the scene is
at least 800 × 400px. Screenshots of Class 4 n1, n4, n8, hw1, hw2, hw3 and hw4 mid-animation.
```

---

## Phase 98: content as points

```
Read docs/UI_V2_4.md section 5. Make the loader accept extra items as a string or {text, kind}.
For Classes 0–6.5, split long intro / answer / extra items (Extra text only, never the notes) into
short items with a lead, and give extra items a kind, keeping the meaning and every number. Add
the content length check. Write docs/content-v2-4-diff.md with every change (before → after) then
STOP and wait. I send that file to my reviewer; continue with Phase 99 only after I say so.
```

---

## Phase 99: check UI v2.4

```
Run check:overflow (must be 0), check:layout, axe (0 errors), the content check and all golden
tests. Take screenshots at 1440 and 375px of Class 4 hw1 to hw4, Class 3 cmp-4 and Class 6 tle-try,
each next to the design pictures. Do not deploy yet: send me the report and go on to Phase 100.
```

---

# Part 26: v2.4 in every class

## Phase 100: one layout for every step

```
Read docs/UI_V2_4_ALL.md section 1. Make the v2.4 stage (title row, scene card with bubble bar,
scene area, counter tiles, Code + Variables under it) and the v2.4 step panel the only lesson
layout, for every step of every lesson. Delete the old layout code paths. Parts with nothing to
show are left out (no empty boxes). poll / poll-reveal use the Guess first option cards.
extraOnly steps show the yellow "whole step is Extra" card. Review mode still works. List every
place where the old layout was still used before you removed it.
```

---

## Phase 101: a v2.4 scene for every diagram type

```
Read docs/UI_V2_4_ALL.md section 2. List every diagram type the code renders. If any is missing
from the table, stop and tell me. Then give each type its v2.4 scene as in the table: the 3D
scenes (loop-machine, nested-rows, memory / call-stack boxes, number strip, factor cubes, memory
cells, machine tray, plate stack, algo-race strips) in the Learn mode scene engine, and the flat
ones scaled to fill the card with large type. Add the counter tiles and the default "How to read
it" text per type, plus the optional `key` field from AUTHORING_V2_4.md. The data and the
narration stay the same, and all golden and sync tests must pass unchanged. Learn layers
(section 3) play inside the same card.
```

---

## Phase 102: coverage check

```
Read docs/UI_V2_4_ALL.md section 4. Add check:v24 and include it in npm test. Run it on all
lessons, fix every ✗ until docs/v24-coverage.md is all ✓, and show me the report. Then take one
screenshot at 1440 × 900 of one step from each class (0, 1, 2, 3, 3.5, 4, 5, 6, 6.5) and one per
diagram type from the table, next to design/screenshots-v2-4/.
```

---

## Phase 103: the writing rules, then deploy

```
Read docs/AUTHORING_V2_4.md. Add the [checked] rules to check:lessons and the content check.
Accept extra items as strings or {text, kind}, and the optional diagram `key`. Move "(… left blank
in the notes.)" lines from notes to source.note. Run everything on Classes 0–6.5. Report anything
that fails that Phase 98 did not already fix, and do not change content yourself beyond Phase 98's
reviewed diff. Then deploy.
```

---

**Check yourself (after Phase 103)**
- On the home page, the box on the right changes animation by itself: tray → loop → halving →
  nested loops → call stack, then back to the start.
- The tabs above it jump to any animation, and the green bar under a tab shows the time left.
- ❚❚ stops everything, and ▶ continues.
- Notes shows the mentor's lines in handwriting on ruled paper, Code shows the code with the
  running line highlighted, and Plain explains it in three short sentences.
- "Open lesson →" opens the right step.
- The rest of the home page has not changed.
- No text sticks out of any box. 2^N shows as 2 with a small raised N, all in one piece.
- The answer options are one per line, and "✓ Your answer" sits on the right without covering
  anything.
- The step panel reads top to bottom: notes, guess, why in numbered points, then small coloured
  tip cards.
- The animation is big and fills the middle. For nested loops you see rows of cubes being placed
  one by one, and the counters for outer, inner and total go up.
- The code and variables are under the animation, side by side.
- Open any class (for example Class 0 primes, Class 3 halving, Class 5 graphs, Class 6 space,
  Class 6.5 functions). Every step looks like the Class 4 Homework 1 design: a big scene in the
  middle, the sentence above it, counters under it, code and variables below, and the clean step
  panel on the right.
- No step shows the old small animation or long one-line text.
- `docs/v24-coverage.md` is all ✓.
