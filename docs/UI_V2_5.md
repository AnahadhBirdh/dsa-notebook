# UI v2.5: the whole lesson on one screen

> **Replaced by [UI_V3.md](UI_V3.md)** for the lesson page's layout (one column, Class page,
> chapters, pop-out). Section 4 (fitting the scenes) still holds.

This builds on UI_V2_4.md and UI_V2_4_ALL.md (the big scenes, MathText, overflow rules, the
scene for each diagram type). Where they disagree, **this file wins**.

Reference: `design/lesson-screen-v2-5.dc.html`, Class 4 Homework 1. It needs the design canvas,
so do not open it directly; use it as the source for sizes, colours and wording. The pictures
show how it must look:
- `design/screenshots-v2-5/lesson-v25-q.png`: the step opens with its question on top of the scene
- `design/screenshots-v2-5/lesson-v25-a.png`: after a wrong pick (the right answer, the pick, Why)
- `design/screenshots-v2-5/lesson-v25-r.png`: watching it run (Code and Variables on the right)
- `design/screenshots-v2-5/lesson-v25-n.png`: the notebook opened over the right column

The student's bug screenshots are in `design/bugs-v2-4/`.

---

## 1. One screen, no page scroll

On a laptop (1280 × 720 and up), the lesson page **never scrolls**. Everything is visible at
once: the scene, the counters, the code, the variables, Back and Next. The page is a full-height
grid under the header (`height: calc(100vh − header)`, `overflow: hidden`):

| rail 64px | stage (flex) | side column 372px | notebook tab 44px |

**Stage**, from top to bottom:
1. **Title row:** eyebrow (`CLASS 4 · TIME COMPLEXITY 2 · HOMEWORK 1`), then the title (24px) with
   the intro after it on the same line (14px `--muted`, cut off with … if too long). On the
   right is the **Question chip** (section 3) when the step has a question.
2. **Scene card** (`flex: 1`):
   - **Bubble bar** (one row): bubble icon, the beat sentence (15px, bold values, `aria-live`),
     then a green Play/Pause pill, `‹ beat n / m ›` and speed (1× → menu 0.5× / 1× / 2×).
     "Step by step" and Restart go in the speed menu.
   - **Scene area** (`flex: 1`): the scene fills it (section 4). A **KEY** strip sits at the
     bottom-left (one line: `KEY  row = one value of i · cube = one round of the while · …`).
   - **Counter tiles:** one line high (label, value, formula cut with …), 0–3 tiles.
3. **Footer nav:** ← Back, progress dots with "Step 11 / 15", and a wide dark **Next** button
   ("NEXT" label and the next step's title, with the green arrow).

**Side column:** **Code** card (`flex: 1.25`) above the **Variables** card (`flex: 1`). Each
scrolls inside itself if needed; neither ever pushes the page.
- Code: header `CODE` with "Class 4, page 9 · C++". Lines **wrap** with a hanging indent (no
  sideways scroll, and the first characters are never cut). Line numbers stay, the active line
  is highlighted, and the footer has "Try it: edit & run →".
- Variables: one tile per variable (name, value; the changed one flashes and its old value is
  struck through), then the **tested now** line (`j > 1 → 4 > 1 ✓`), then "This row" (one
  sentence). Arrays as a row of cells with indexes.

**Smaller screens:** under 1180px the side column is 320px. Under 1000px the side column moves
under the stage and the page may scroll (tablets). Phones as before.

**Remove:** the `Scene | Table` switch and all table views (keep the table data only where tests
use it), and the old step panel on the right.

## 2. Every step fills the same places
- A step **with code**: Code + Variables on the right (every time; today some steps with code
  show none: Class 6 sum4 and pSum, for example).
- A step **without code**: the notebook (section 3) is shown **open and docked** in the side
  column (no overlay, no ✕), so the right side is never empty.
- A step with no animation (static diagrams): the scene area shows the static picture centred.
  The bubble bar shows the step's intro and hides Play.

## 3. The question pop-up and the notebook

**Question pop-up** (for `predict`, `poll`, and Learn checkpoints):
- When a step with an unanswered question opens, the question **pops up over the scene area**
  (a card up to 560px wide, centred, with the scene dimmed behind it; 0.22s pop; none with
  reduced motion). The animation waits.
- The card has `GUESS FIRST` and "before you watch it run", ✕, the question (Space Grotesk 19px),
  the option cards from UI_V2_4 §1, then:
  - after a pick: a box with the verdict ("Right! …" in green, or "The answer is B: …" in
    purple), the right option marked "✓ Answer", the pick "✗ Your pick", and the **Why** points
    (numbered, bold lead, from `answer[]`);
  - buttons: "Show me the answer" (before a pick; counts as a guess) or "Close", and the dark
    **Watch it run ▶**, which closes the card and plays the scene.
- Esc or ✕ closes it. The **Question chip** in the title row reopens it ("? Question" in purple,
  then "✓ Question answered" in green).
- Going to another step closes it. An answered step does not pop up again (the chip still
  reopens it).
- Learn checkpoints pop up at their beat, pause the scene, and continue after the answer.
- Focus moves into the card and back to where it was, and the card is a `dialog`.

**Notebook** (replaces the old step panel):
- A slim **tab on the right edge** (44px): book icon, the vertical label
  `NOTEBOOK · NOTES · WHY · TIPS`, and a `N` key hint. Click or press **N** to open.
- It opens as a card that **slides over the side column** (not over the scene), with:
  `STEP 11 / 15`, tag, ☆ Bookmark, ↻ Review, ✎ My notes, ✕; then From the notes (the ruled Caveat
  card; app comments in plain muted text under it), Why (after the question is answered),
  callouts by kind, complexity chips with Extra, and the links (Practise this, Read the theory).
- It closes with ✕, Esc or N. The open/closed choice is remembered for the session.
- The first time a reader sees it, the tab glows once with the tooltip "The mentor's notes are
  here".

## 4. Scenes always fit their box (bugs from the student's videos)
1. **Fit:** each scene measures its drawing (the bounds of everything it draws, labels included)
   and sets the SVG `viewBox` to those bounds + 16px padding, with
   `preserveAspectRatio="xMidYMid meet"`. 40px is reserved at the bottom for the KEY strip.
   Nothing is ever drawn outside the scene area (Class 6 space steps 14–17 drew cubes over the
   rail, and labels over the key).
2. **space-tally:** one row per declaration. The declaration is in a fixed label column on the
   left, cubes in the middle (wrapping to more rows at the area's width, "…" after 40), and the
   bytes on the right. Labels never overlap cubes.
3. **The KEY must match the scene.** For code-run trace without `callStack`:
   "box = one variable · ↓ = the index being read". The "top box = the function running now"
   wording is only for call-stack scenes.
4. **No double values:** code-run trace scenes stop drawing scalar variable boxes; the Variables
   card shows them. The scene keeps arrays, memory, output and call boxes.
5. **No repeated sentence:** a scene never prints the bubble's sentence again inside the
   picture (Class 6.5 "Each function has its own memory block"). Narration markdown (`**bold**`)
   is always rendered, never shown as stars.
6. Small scenes (Class 1 factor strip at the start, Class 3 loop with N = 5) are centred and
   scaled up by the fit rule, so there is no big empty area above them.

## 5. The map rail and the header
The rail starts **under** the header and is sticky at `top: header height`. The header is above
it (`z-index`), so the MAP button never covers "DSA Notebook". Since the lesson page no longer
scrolls, this matters for theory and practice pages and smaller screens.

## 6. Checks (new)
- `check:one-screen`: for every step of every lesson at 1440 × 900, 1366 × 768 and 1280 × 720:
  - `document.scrollingElement.scrollHeight <= innerHeight` (no page scroll);
  - the scene area is at least 360px tall at 1280 × 720 and 440px at 1440 × 900;
  - for steps with code, the Code and Variables cards are fully inside the viewport;
  - Back and Next are inside the viewport.
- `check:scene-fit`: on every beat of every step, every drawn element's box is inside the scene
  area and does not overlap the KEY strip.
- `check:overflow` and `check:v24` from Part 25/26 keep running. check:v24 is updated: the
  layout is the v2.5 one, and the table view is no longer expected.
