# Build plan, part 27: UI v2.5 (the whole lesson on one screen)

Run this after Parts 24–26. Feedback on the deployed v2.4: you had to scroll to see the counters,
code and variables; the Table view was useless; some steps showed no code; scenes spilled out of
their box; and the MAP button covered the logo. This part puts the whole lesson on one screen:
the scene in the middle, Code and Variables on the right, questions popping up over the scene,
and the step text in a notebook tab.

Unzip this kit into `dsa-notebook`, replacing files:
- `docs/UI_V2_5.md` (new): read it first. It wins over UI_V2_4.md and UI_V2_4_ALL.md.
- `design/lesson-screen-v2-5.dc.html` (new): the source for sizes and wording (needs the design
  canvas; never import it)
- `design/screenshots-v2-5/` (new): 4 pictures of how it must look
- `design/bugs-v2-4/` (new): the student's screenshots of the bugs
- `PROMPTS-PART27.md` (this file)

Commit: `git add -A && git commit -m "Spec for UI v2.5"`

Rules: every phase builds, lints and tests, and commits as `Phase NN: …`. Golden tests must not
change. Deploy only at the end of Phase 108.

---

## Phase 104: one-screen layout

```
Read docs/UI_V2_5.md sections 1, 2 and 5, and look at every picture in design/screenshots-v2-5/
and design/bugs-v2-4/. Build the full-height lesson grid (rail | stage | side column | notebook
tab) with no page scroll on laptops: the title row with the intro on the same line, the scene card
(one-row bubble bar with Play, ‹ beat ›, speed menu; the scene area; one-line counter tiles), and
the footer nav (Back, dots, Next). Put Code (wrapping lines with hanging indent, no sideways
scroll) and Variables (tiles, tested-now line, This row) in the side column for every step with
code. Find and fix why some steps with code showed no code (Class 6 sum4 and pSum, for example).
Remove the Scene | Table switch and the table views, and remove the old step panel. Fix the rail
so it sits under the header and never covers the logo.
```

---

## Phase 105: the question pop-up and the notebook

```
Read docs/UI_V2_5.md section 3. Build the question pop-up over the scene area: it opens when a
step with an unanswered predict / poll opens (Learn checkpoints open at their beat), with the
option cards, the verdict box with Why points, Show me the answer / Close, and Watch it run ▶.
The Question chip reopens it. It closes on Esc, ✕ or a step change, and answered steps don't pop
up again. Build the notebook tab (N key) and the slide-over notebook over the side column with
the step header, From the notes, Why, callouts, complexity chips and links. On steps without code
the notebook is docked open in the side column. Focus handling, dialogs and reduced motion as
specified.
```

---

## Phase 106: scenes fit their box

```
Read docs/UI_V2_5.md section 4. Make every scene fit its area (viewBox from the drawing's bounds +
16px, meet, 40px kept for the KEY strip). Redo the space-tally layout (label column, wrapping
cubes, bytes column). Fix the KEY texts so they match the scene type. Stop drawing scalar
variable boxes in code-run trace scenes. Remove any in-scene copy of the bubble sentence, and
render **bold** in narration everywhere. Show me before and after screenshots of Class 1 "N = 24
→ 8 factors" (first beat), Class 3 "Compare iterations instead", Class 6 steps 14, 15, 16 and 17,
and Class 6.5 "Each function has its own memory block".
```

---

## Phase 107: checks

```
Add check:one-screen and check:scene-fit as specified in docs/UI_V2_5.md section 6, and update
check:v24 for the v2.5 layout (no table view expected). Run them on every lesson and fix
everything until they all pass. Include them in npm test.
```

---

## Phase 108: screenshots and deploy

```
Take screenshots at 1440 × 900 and 1280 × 720 of: Class 4 hw1 (question open, then after
answering, then mid-animation, then with the notebook open), one step from every class, and one
step without code (notebook docked). Put each next to the matching picture in
design/screenshots-v2-5/. Then deploy and send me the report with the check results.
```

**Check yourself**
- Open any step on your laptop: you see everything without scrolling: the scene, the counters,
  the code, the variables, Back and Next.
- There is no Table button any more.
- A step with a question opens with the question on top of the animation. Answer it, press
  "Watch it run", and the animation plays. The "? Question" chip brings it back.
- The NOTEBOOK tab on the right edge (or the N key) opens the mentor's notes, the Why and the tips
  over the code column. ✕ closes it.
- No animation sticks out of its box, and the MAP button never covers "DSA Notebook".
