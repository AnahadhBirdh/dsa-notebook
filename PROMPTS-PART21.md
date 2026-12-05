# Build plan, part 21: UI v2, "the notebook lab"

The new look Anahadh designed and approved: dark notebook-at-night colours (purple ink,
highlighter green, red for TLE), a three-column lesson screen, a 3D "1-second tray" scene with
notebook-paper cubes, a narration lane (bubble, result card, figure tiles, editor-style code), a
step strip with a segmented progress bar, a step card with "Next: …", and a live state panel.

**Do Part 20 (Learn mode) first.** This part restyles everything Part 20 builds and adds one
scene kind (`tray`).

Unzip this kit into `dsa-notebook`, replacing files:
- `docs/UI_V2.md` (new): the full spec. Read it first
- `design/lesson-screen.dc.html` (new): the approved design. Reference only: open it in a browser
  to look at it; never import it into the app
- `learn/class-06.json`: step tle-try gains the `tray` scene (move to `src/learn/` in Phase 81)
- `tests/scene-golden.json`: now also has `class-06/tle-try`
- `PROMPTS-PART21.md` (this file)

Commit: `git add -A && git commit -m "Spec + design for UI v2"`

---

## Phase 77: tokens and fonts

```
Read docs/UI_V2.md sections 1 and 9, and open design/lesson-screen.dc.html in a browser.
Create src/styles/tokens.css with every token (including --faded: the design's darker greys fail
contrast, use --faded there), load Space Grotesk, Inter and JetBrains Mono (display=swap), and
switch the whole app to the tokens. Add a lint check that fails on raw hex colours outside
tokens.css and the scene palettes. Focus ring: 2px --ink everywhere. No layout changes yet.
Run build, lint, test; take Playwright screenshots of the home page and Class 6 step 6 at 1440px
and show me.
```

---

## Phase 78: app shell and the three columns

```
Read docs/UI_V2.md sections 2, 4 and 5. Build the new header (logo tile, nav pills, Learn/Revise
switch, Ask Satya Sir button), the course sidebar (modules, class rows with status dots, Coming
next, progress bar), the step strip (segmented progress bar + step cards + NEXT SECTION card,
aria-current="step", horizontal scroll with snap when too many) and the step column (step card
with tag chip, Picture it / Notice / Careful callouts, Back + green "Next: {title} →", theory
link; the live state panel component that diagrams fill with rows). Keep every existing feature
(bookmarks, review, my notes, practice links, Notes only and Review modes) and put them in the new
places. Responsive: step column under the lesson at < 1100px, sidebar as a drawer at < 760px.
Keyboard: ← → steps, Space play/pause.
Run build, lint, test, the layout e2e tests (update them to the new layout), and show me
screenshots at 1440, 1024 and 375px of Class 6 step 8.
```

---

## Phase 79: the stage and the narration lane

```
Read docs/UI_V2.md section 3. Rebuild the stage card: eyebrow + h1 + See it / Notes view switch;
scene on the left on graph paper; the narration lane on the right with the bubble (speaker icon,
who, beat dots, text, tail), the result card, two figure tiles and the editor-style code panel
(tab label, running dot, highlighted running lines with the purple bar, Open in Playground);
controls row at the bottom. The pointer line must start at the bubble's real tail position
(measure with ResizeObserver, re-measure on resize and on every beat) so it always touches the
bubble at any width. Below 900px the lane goes under the scene (LEARN_MODE.md). Every existing
diagram type renders in this stage and uses the lane, restyled with the tokens (UI_V2.md
section 8).
Tests: the bubble never overlaps the scene (Part 20 test) and the pointer's end is within 2px of
the tail's centre at 1440, 1024, 768 and 375px for every frame of Class 6 tle-try, sc-maxarr and
Class 4 step 5.
Run build, lint, test.
```

---

## Phase 80: the 3D scene kit

```
Read docs/UI_V2.md section 6. Build src/scenes/iso/: the isometric projection helper, cube and
platform builders (paper cubes with ruled-line faces, red cubes, slabs with paper tops and grids,
the shadow ellipse), leader chips, the stopwatch and the key. Precompute polygons in the scene
state machines; one SVG per scene; back-to-front order by i + j then layer. Motion: drop, rise,
pulse and ring easing exactly as in the spec; reduced motion shows end states. Then redraw the
five Part 20 scene kinds in this language as described in section 6 (the golden tests from
Part 20 must still pass unchanged: only the drawing changes).
Performance: 500 cubes at 60 fps on a mid laptop (measure with the Performance panel and tell me
the frame time).
Run build, lint, test; screenshots of one beat of each scene kind.
```

---

## Phase 81: the tray scene and the final check

1. Move `learn/class-06.json` to `src/learn/`.
2. Paste:

```
Read docs/UI_V2.md section 7. Add the scene kind "tray" (state machine, drawing, anchors,
actions, placeholders, number formats) and make the live state panel list its cases (click a row
= load). Run the golden test: class-06/tle-try must match tests/scene-golden.json exactly, along
with all Part 20 scenes. Then compare Class 6 step tle-try at 1440 × 1080, beats 1 and 5, with
design/lesson-screen.dc.html opened in a browser at the same size: show me both screenshots side
by side and list any differences you could not match. Run axe on that page (0 contrast errors),
build, lint, test, then deploy.
```

**Check yourself** (deployed app)
- Class 6 → "Try it: will it TLE?": cubes drop into the tray; O(N²) turns the rim red, stacks red
  cubes, raises three dashed trays and shows "× 100 trays"; the stopwatch goes red at 100 s.
- The purple line always touches the bubble's tail, also after resizing the window.
- The step strip's current segment fills as you press Next beat.
- Any older lesson (Class 3, Class 4) uses the same colours, lane and code panel.
- At phone width everything is one column and readable.
