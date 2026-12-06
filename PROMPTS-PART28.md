# Build plan, part 28: fixes after the v2.5 review

Run this after Part 27. I went through the deployed site (6 Dec, 1440 × 900 and 1280 × 720). The
v2.5 layout works: no page scroll, Code and Variables on the right, the question pop-up, the
notebook tab, and the notebook docked on steps without code. These are the bugs I found. One
phase, then deploy.

Commit this file first: `git add -A && git commit -m "Spec for Part 28 fixes"`

---

## Phase 109: v2.5 fixes

```
Fix these, each with a test, then run all checks (one-screen, scene-fit, overflow, v24, golden)
and deploy.

1. Question pop-up runs out of the scene area. On Class 4 hw1 at 1440 × 900, after answering,
   the card is 669px tall and ends at y = 892. It is cut by the scene card, and the Close and
   Watch it run buttons are hidden behind the footer. Fix: the card's max-height is the scene
   area minus 32px; the body (question, options, verdict, Why) scrolls inside the card; the
   buttons row stays fixed at the card's bottom. Test: for every step with a question, before and
   after answering, at 1440 × 900 and 1280 × 720, the card and both buttons are fully inside the
   scene area.

2. Why points: the lead is wrong when an item has no ":" lead (Class 4 hw1 point 3 shows
   "Course plan." as a bold lead), and "Check …" items show as plain text after the list. Fix: a
   bold lead only when the item starts with a lead ending in ":" or "→" within 40 characters;
   otherwise no bold. The item that starts with "Check" or contains "N = <number> →" goes in the
   green Check box. Items that say where a question comes from (course plan) go last, as a small
   muted note, not a numbered point.

3. nested-rows floor: the floor draws each row as a long strip that runs far to the right (Class 4
   hw1), so the shelf looks stretched and off-centre. Fix: draw one floor cell per inner slot,
   with columns = the largest inner count of any row (4 for hw1), as in
   design/lesson-screen-v2-5.dc.html. Then fit the scene to that floor.

4. Variables are one beat behind on the "end" beat of nested-rows: Class 4 hw1 beat 6 says "The
   inner check is false" while Variables shows j = 2 (it must be 1, the value being tested).
   Fix it, and add it to the sync test (the narration numbers equal the Variables values on every
   beat, for nested-rows too).

5. space-tally scenes start almost empty: Class 6 step 16 beat 1 shows one tiny cube in a huge
   empty area. Fix: compute the fit (viewBox) once from the drawing of the **last** beat, and keep
   it for every beat, so the picture is big from the start and does not jump. Also the Variables
   card on space-tally steps shows "The values show here while the code runs" for the whole
   step. Show the **Memory** tally there instead (input / output / auxiliary bytes so far, the
   formula, the Big O), as UI_V2_2 §5 says for memory scenes.

6. Call-stack plates: the label "main: a=10 b=5 x=100 y=200" runs past the plate's edges (Class 6.5
   step 22), and the TOP tile is cut ("main: a=10 b=5 x=…"). Fix: the plate label shows the
   function name in bold and its variables under it in a smaller line, sized to fit inside the
   plate (shrink the text down to 12px, then wrap); the TOP tile shows only the function name
   ("main()").

7. Cube labels disappear. Every cube must show the inner variable's value, but on Class 4 hw2
   (row i = 8: the cubes for j = 6 and 7 have no number) and hw3 (the stacked towers) many cubes
   are blank. Fix: draw every label in a separate layer on top of all cubes (so a later cube can
   never cover it), with no cap on how many are labelled. In a tower, each cube shows its value on
   its front face. Row labels (i = 1 …) also go in the top layer (hw3 hides "i = 1" behind a
   tower). Test: on every beat of every nested-rows step, the number of visible cube labels equals
   the number of cubes.

8. Variables shows j = "—" while the inner loop is running on hw2, hw3 and hw4 (for example hw2
   beat 51: row i = 8, 8 rounds, j shown as "—"). j must show its current value on every cube
   beat, the value that fails the check on the "end" beat (j = i for hw2, j = 2^i for hw3), and
   "—" only between rows, when j does not exist. Add every nested-rows step to the sync test
   (narration numbers = Variables values on every beat).

9. Long rows: hw3 (16 cubes in its last row) mixes towers and flat cubes in one scene, which is
   hard to read. Rule: the scene has columns = the largest inner count, and the cube size shrinks
   so the longest row fits the scene width (up to 24 columns). Only above 24 does every row
   stack in towers of 5, the same way for all rows. hw3 (16) and hw4 (25 with k = 2 → towers)
   must look tidy.

10. The bubble says "One more round of the inner loop. Row i = 8 has 8 so far." for every cube.
    Use the real check, as on hw1: "j = 6: 6 < 8 is true, so print("Hello2") runs. Round 7 of 8
    for i = 8." (hw3: "j = 11: 11 < 2^4 = 16 is true …"). The wording comes from the loop's
    condition and body label, so it works for every nested-rows step.

Screenshots after the fixes, at 1440 × 900: Class 4 hw1 after answering (whole card visible),
hw1 mid-animation, Class 6 steps 14 and 16 at beat 1, and Class 6.5 step 22, plus hw2 and hw3 near the end (all cubes
numbered, j shown in Variables).
```

**Check yourself**
- Answer the Class 4 Homework 1 question: the whole card, with Close and Watch it run, is visible.
- The nested-loop shelf is a neat grid of cells in the middle, and j shows 1 when the inner loop
  stops.
- Class 6 space steps show a big picture from the first beat, and the right side shows the memory
  totals.
- In Class 6.5 the call boxes' text fits inside the plates.
- In Homework 2 and 3 every cube has its number, j shows its value in Variables, and the bubble
  says the real check (j = 6 < 8 …).
