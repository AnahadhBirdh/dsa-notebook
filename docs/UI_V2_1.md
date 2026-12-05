# UI v2.1: fixes after the first build (spec)

Amends docs/UI_V2.md and docs/LEARN_MODE.md. Where they disagree, **this file wins**. Reference
design: `design/lesson-screen-v2-1.dc.html` (open it in a browser; click Class 6 in the sidebar,
Play, Back / Next). The first design, `design/lesson-screen.dc.html`, is still the reference for
colours, cubes and the narration lane.

Bugs reported by Anahadh (screen recording + 12 screenshots, 5 Dec):
1. The pointer line ("the string") to the dialog bubble shakes when the page scrolls or moves.
2. Things overlap: the TLE card covers the CPU scene; the instruction chips run out of their box;
   "no verdict yet" sits on top of the iteration strip; in the loop machine the iteration-counter
   tower covers the track and the gate; the label "i: 0 iterations" is cut in half by the
   pointer line / bubble.
3. The bubble sometimes sits under the scene. It must sit to the side, as in the design.
4. The step strip under the stage wastes space. Steps move into the course sidebar.
5. The scene is small with a lot of empty space (e.g. Class 6 Sum4 trace view).
6. The Play button looks like "one step forward" and sits next to the step-back button.

## 1. The pointer line: stable, never shaking

Cause (most likely): the line is positioned from viewport coordinates and re-measured on scroll
(or with `position: fixed`, or with a transition on the path), so it lags one frame behind the
content and jitters.

Rules:
- **One SVG overlay per stage**: `position: absolute; inset: 0; pointer-events: none;` placed
  inside the stage card (the element that contains both the scene and the lane). Not fixed, not
  in a portal, not on `body`.
- Endpoints in **stage-local coordinates**: `rect(el) − rect(stage)` for the bubble tail;
  for an anchor inside the scene SVG, map its point with `svg.getScreenCTM()` and subtract the
  stage rect. Both rects move together when the page scrolls, so the difference never changes.
- **Recompute only when something really moves**: beat change, `ResizeObserver` on the stage,
  scene, lane and bubble, `document.fonts.ready`, and `transitionend`/`animationend` of the
  anchor. **Never** in a scroll listener and never in a continuous `requestAnimationFrame` loop.
- Round coordinates to 0.5px. No CSS transition on `d`; when the anchor changes, fade the old line
  out and the new one in (150ms opacity).
- Drawing order: scene geometry → pointer line → labels and chips (chips have an opaque
  background, so the line goes under them, never across their text) → bubble.
- The line starts at the bubble's tail, runs through the gutter between lane and scene, and ends
  with a dot on the anchor's nearest edge. It never enters a chip or a text box.

## 2. The bubble always on the side

- At stage widths ≥ 880px the stage is two columns: **scene** (grows) and **lane** (280px):
  bubble → result card → figure tiles → code panel, exactly as in the design. The code panel lives
  in the lane (not in a separate column inside the stage). The Variables panel moves to the live
  state panel in the step column.
- Below 880px the lane goes under the scene, full width; the line then goes up from the bubble's
  top edge.
- The bubble has no fixed height; long text grows the bubble downwards and pushes the result card
  down. The bubble never covers anything.

## 3. No overlaps, no text outside its box

Every scene kind is laid out in **zones** (a grid inside its viewBox) and every element belongs
to exactly one zone:

| Zone | Holds |
|---|---|
| `main` | the 3D geometry (tray, track, CPU, memory slab) |
| `labels` | leader chips (top-left and bottom-left bands) |
| `instruments` | stopwatch, iteration counter, odometer (right band) |
| `key` | the legend line (bottom band) |

- Chips size themselves to their text (measure with `getComputedTextLength` once fonts are
  ready) with 12px side padding; text longer than the zone wraps to a second line, then
  truncates with "…" and a `<title>` tooltip. No text may overflow its box.
- **Verdicts are not drawn inside scenes.** The verdict lives in the lane's result card only (this
  fixes the TLE card covering the CPU). The scene may tint (red rim, red cubes) but adds no card.
- `machine`: the instruction chips wrap into rows inside the `main` zone (max 5 per row); the
  "no verdict yet" chip is removed (the result card says "Run it to see the verdict").
- `loop-machine`: the iteration counter is its own `instruments` zone to the right of the track
  end, at least 24px clear of the gate and the last tile. Show at most 10 cubes in the tower, then
  "+n" on top; the number "ITERATIONS 8" stays under it. The gate stands over the tile being
  checked and is drawn after the track but before the token.
- Variable chips like "i: 0 iterations" sit fully inside the scene with 8px margin; the pointer
  line never starts or passes inside the scene's label zones.
- Test (`npm run check:layout`): for every frame of every scene and every diagram in every
  lesson, at 1440, 1024 and 375px: (a) no two text boxes intersect; (b) no text box intersects
  geometry of another zone; (c) every text box is inside its parent box and inside the scene
  viewBox with ≥ 8px margin; (d) the bubble does not intersect the scene; (e) the pointer path does
  not cross any text box. Report every failure with lesson, step, frame and the two elements.

## 4. Steps move into the course sidebar (step strip removed)

Remove the step strip under the stage. The course sidebar becomes a **tree**:
`class → sections → steps`.
- Class row: status dot (✓ green / purple ring for the current class / grey ring), title, a ▸
  chevron that rotates 90° when open. Clicking toggles it (height animation 200ms, reduced motion:
  instant). The current class is open on page load; others closed.
- Section rows (indented, dashed guide line on the left): title, "done/total" in mono, a 3px
  progress bar (green when complete, purple while in progress; on the current section it fills
  with the beats of the current step). The current section is open; clicking a section opens or
  closes its steps.
- Step rows: a small number tile (✓ on green for seen, number on purple for current, grey for
  not seen) and the title. The current step: ink-soft background, purple border,
  `aria-current="step"`. Clicking a step opens it.
- ARIA tree: `role="tree"`, `treeitem`, `aria-expanded`, `aria-level`; keyboard: ↑ ↓ move, → opens,
  ← closes / goes to parent, Enter opens the step. The current step is scrolled into view on load.
- Sidebar width 260–290px, its own scroll (sticky under the header, height = viewport − header).
- Phones (< 760px): the sidebar is a drawer, opened from a "Steps" button in the stage header that
  shows "Step 5 / 29".

## 5. A bigger stage

- With the strip gone, the stage card gets `min-height: calc(100vh − header − 48px)`.
- The scene fills the scene column: the SVG is `width: 100%` and its height is the stage's free
  height; `preserveAspectRatio="xMidYMid meet"`; each scene's viewBox is fitted tightly around its
  zones (≤ 24px empty margin), so no big empty areas.
- Diagrams without a 3D scene (code-run trace, loop-run, derivation …) also fill the scene column:
  e.g. code-run trace shows a large "Output so far" panel and the array/variables drawn big in the
  scene area (array as a row of cells with index labels and the i pointer), not a small strip.

## 6. Clear playback controls

Left to right:
1. **Play / Pause**: a green pill (44px high): a dark circle with a ▶ (or ❚❚) icon + the word
   "Play" / "Pause". The only green control in the bar, so it can't be mistaken for a step button.
2. A thin divider.
3. **Beat stepper** group: "‹ Back" | "beat 5 / 12" (mono) | "Next ›". Chevrons, never triangles.
4. **Restart** (text button with a circular-arrow icon).
5. Spacer, then **Step by step** toggle and **Speed** 0.5× / 1× / 2×.
Keyboard: Space = play/pause, ← → = previous/next beat, Shift + ← → = previous/next step,
R = restart. A small "?" button shows these keys.

## 7. How the app does it (implementation notes, Part 22)

- **Why the line shook (Part 21)**: the pointer was a `position: fixed` SVG portaled to `<body>`,
  drawn in viewport coordinates and re-measured in a scroll listener (plus a 250 ms interval, a
  700 ms animation-frame loop after each beat and a MutationObserver), and the bubble slid with a
  250 ms transition. The browser scrolls the page first and the listener redrew the line a frame
  later, so it lagged and jittered. Now (`src/components/guide/Bubble.tsx`): one absolute SVG
  inside the stage body (`.anim__body`), stage-local coordinates rounded to 0.5 px, re-measured on
  beat change, ResizeObserver, fonts ready, transition / animation end and once 650 ms after a
  beat; never on scroll. The route (`src/lib/pointerPath.ts`) tries several elbows and takes the
  first that crosses no text box. Test: `tests/e2e/pointer.spec.ts`.
- **Lane beside the scene**: the rule is "the stage body is ≥ 600 px wide" (scene ≥ 320 px + the
  280 px lane + the 28 px gutter), not 880 px: with the sidebar and the step column, the stage on a
  1440 px laptop is ~730 px wide, so 880 px would put the lane under the scene on every laptop
  (the opposite of "the bubble is always to the right of the animation on a laptop").
- **Code panel in the lane** (`src/lib/laneCode.ts`); the Variables panel in the step column; the
  code-run picture also draws the variables and arrays big (`TraceBoard`).
- **Verdicts** only in the lane's result card (`data-anchor="verdict"`, so beats that point at the
  verdict still find it); a Try-it run's result is a line in the Try-it panel.
- **Zones**: scene SVGs mark `data-zone` (main, labels, instruments, key); chips size themselves
  to their text (wrap, then "…" with a tooltip).
- **`npm run check:layout`** (`tests/layout/`): rules (a)–(e) on every frame of every scene and
  animated diagram (Learn scenes and their Notes view), at 1440, 1024 and 375 px; the report is
  written to `tests/layout/report.txt`. `LAYOUT_LESSONS=class-03` / `LAYOUT_WIDTHS=375` run a part.
- **Keys**: Space, ← → (beats; a step without an animation: steps), Shift + ← → (steps), R, and the
  "?" popover in the control bar.
- **Sidebar tree**: `src/components/layout/CourseSidebar.tsx` (ARIA tree, roving tab stop, folds
  that animate with `grid-template-rows` and are `inert` when closed). The step strip is gone.
