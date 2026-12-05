# Build plan, part 22: UI v2.1 fixes

Fixes the bugs found after Part 21 (shaking pointer line, overlaps, bubble under the scene, step
strip, small scene, confusing Play button). Do it right after Part 21.

Unzip this kit into `dsa-notebook`, replacing files:
- `docs/UI_V2_1.md` (new): the fixes spec. It wins over UI_V2.md and LEARN_MODE.md where they
  differ. Read it first
- `design/lesson-screen-v2-1.dc.html` (new): updated design (steps in the sidebar, Play button,
  side bubble). Reference only: open it in a browser, never import it
- `PROMPTS-PART22.md` (this file)

Commit: `git add -A && git commit -m "Spec for UI v2.1 fixes"`

Every phase: run build, lint, test. None of the golden tests (scenes, complexity, interpreter)
may change: these are drawing and layout fixes only.

---

## Phase 82: the pointer line that never shakes

```
Read docs/UI_V2_1.md section 1. First find and tell me why the line shakes now (scroll listener,
position fixed, viewport coordinates, transition on d, rAF loop?). Then rebuild it: one absolute
SVG overlay inside the stage card, endpoints in stage-local coordinates (anchor via getScreenCTM),
recomputed only on beat change, ResizeObserver, fonts ready and animation end; never on scroll;
coordinates rounded to 0.5px; drawn under chips and over geometry; fade between anchors.
Test: Playwright scrolls the page in 1px steps for 300px and moves the window; the path's d
attribute must not change at all. Resize 1440 → 1024 → 1440: the dot stays on the anchor and the
start stays on the bubble's tail (±1px).
```

---

## Phase 83: bubble on the side, no overlaps

```
Read docs/UI_V2_1.md sections 2 and 3. Make the stage two columns at >= 880px (scene + 280px
lane: bubble, result card, figure tiles, code panel), the lane under the scene below that. Move
the Variables panel to the live state panel. Lay out every scene kind and diagram in zones; chips
size to their text, wrap, then truncate with a tooltip; remove verdict cards and "no verdict yet"
from inside scenes (verdict only in the result card); machine chips wrap in rows; loop-machine
counter tower in its own zone, max 10 cubes then "+n".
Add npm run check:layout with the five rules (a)–(e) for every frame of every scene and diagram at
1440, 1024 and 375px. Show me its report before and after your fixes; the final report must be 0
failures. Then screenshots of: class-06 tle-assume beat 6, tle-rule last beat, class-03 cmp-4
last beat, it-4 checkpoint beat, it-6 first beat.
```

---

## Phase 84: steps in the course sidebar

```
Read docs/UI_V2_1.md section 4 and open design/lesson-screen-v2-1.dc.html (click the classes).
Remove the step strip under the stage. Turn the course sidebar into the class → section → step
tree: chevrons, animated open/close, done/total and progress bars per section (the current one
fills with beats), current step highlighted with aria-current, click to open a step, ARIA tree
roles and keyboard, current step scrolled into view, its own scroll, drawer on phones with the
"Steps · 5 / 29" button. Keep bookmarks/review markers on step rows if they existed in the strip.
e2e: open Class 3 step 5 from the sidebar; Shift+→ moves to step 6 and the sidebar highlight
follows; collapsing Class 3 and reopening keeps the highlight.
```

---

## Phase 85: bigger stage and clear controls

```
Read docs/UI_V2_1.md sections 5 and 6. Make the stage fill the screen height, the scene fill its
column with tight viewBoxes (<= 24px empty margin), and give non-3D diagrams the big layout (e.g.
code-run trace: big output panel, big array cells with the i pointer). Rebuild the control bar:
green Play/Pause pill with icon + word, divider, "‹ Back | beat n / m | Next ›" group, Restart,
then Step by step and Speed; keyboard Space, ← →, Shift+← →, R and a "?" keys popover.
Screenshots at 1440 and 375px of class-06 sum4 (trace), tle-try (tray) and class-03 cmp-4, then
deploy.
```

**Check yourself**
- Scroll and resize while an animation is on screen: the purple line does not move at all on
  scroll and stays attached on resize.
- No label, chip or card overlaps another anywhere (look at Class 6 "10⁸ iterations per second"
  and "Will my code pass?", Class 3 "Compare iterations instead").
- The bubble is always to the right of the animation on a laptop.
- Steps are in the sidebar under each class; the area under the animation is gone and the
  animation is bigger.
- The green "Play" button is clearly different from "‹ Back" and "Next ›".
