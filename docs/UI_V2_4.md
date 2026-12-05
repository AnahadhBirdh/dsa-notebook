# UI v2.4: no text overflow, a clear step panel, a big scene

This builds on UI_V2_2 (light theme, map rail, live state panel). Where this file and an earlier UI
file disagree, this file wins.

Reference design: `design/lesson-screen-v2-4.dc.html`, Class 4 Homework 1. It needs the design
canvas, so do not open it directly; use it as the source for exact sizes, colours and wording.
The pictures show exactly how it must look:
- `design/screenshots-v2-4/lesson-v24-a.png`: before the reader guesses
- `design/screenshots-v2-4/lesson-v24-b.png`: after the reader guesses (picked B)

The bugs this fixes are shown in `design/bugs-v2-3/*.png` (the student's screenshots).

---

## 1. Text never leaves its box

**Bug:** answer options such as `2^N`, `About 4^N/2 (2^N(2^N + 1)/2)` and `About N^(k+1)/(k+1)` break
into pieces ("2 N", "About 4 N /2 N (2"). Text also runs into the next card, and the "✓ right
answer" badge covers the option text.

**Cause:** the option button is a flex row, and the maths renderer outputs several text nodes and
`<sup>` elements. Each piece becomes its own flex item.

**Rules:**
1. **One maths component.** `<MathText text="…"/>` turns `^x`, `^(…)`, `_x`, `log2`, `sqrt()` and so
   on into **one inline `<span>`** that contains text and inline `<sup>`/`<sub>`, never anything
   else. `sup`/`sub` are 0.72em, with `line-height: 0` so they don't push lines apart. Use it
   everywhere content text is shown: titles, intros, notes, options, answers, the bubble, the up
   next line, the map card and practice.
2. **No flex or grid container may have bare text or `<sup>` as direct children.** Text always
   goes inside one wrapping element.
3. **Option cards** (practice and Guess first): a vertical list, full width. Each card is a grid
   `28px | minmax(0,1fr) | auto` (letter chip | text | result label), and the text column has
   `min-width: 0; overflow-wrap: anywhere`. The result label ("✓ Your answer", "✓ Answer",
   "✗ Your pick") goes in the third column and never sits on top of the text. Never use four
   fixed columns for options.
4. Every text block: `min-width: 0` on flex/grid children, `overflow-wrap: anywhere` for code-like
   tokens, and no fixed heights on text containers.
5. **Overflow check (new test, `check:overflow`):** for every step of every lesson, every practice
   question and the home page, at 1440 × 900, 1280 × 720 and 375 × 812, with and without an answer
   picked, no element may have `scrollWidth > clientWidth + 1` (except code blocks, which scroll on
   purpose), and no text box may overlap a sibling box. The report lists step id, element and
   size. It must be 0 before deploy.

## 2. The step panel (right, 400px)

Algo Lab's step text is easy because it is short, broken into small parts, and each part has a
job. Our panel showed everything as long single lines. The new order, top to bottom:

1. **Header (fixed):** `STEP 11 / 15`, the tag chip, then three 30px icon buttons (☆ Bookmark,
   ↻ Review, ✎ My notes) with aria-labels and tooltips, replacing the big pill buttons. Under them
   the title (Space Grotesk 22px) and the `intro` as one line of 14.5px `--text-2`.
2. **From the notes:** label `FROM THE NOTES · page N`, then a ruled-paper card (Caveat, as on the
   home page) with the mentor's `notes` lines, **one line per array item**. Lines that are app
   comments rather than the mentor's words (like "(The i-table … are left blank in the notes.)")
   are shown under the card in plain 13px `--muted`, not in handwriting. Code lines in the notes
   are mono.
3. **Guess first** (moved here from the stage): a card with the chip, the question (15px, 600) and
   the option list from section 1. Picking an option shows right or wrong at once, and the right
   one is always marked.
4. **Why** (only after a guess; before that a dashed hint card "Pick an answer to see why…"): a
   numbered list. Each `answer` item is one point: a **bold lead** (the part before the first `:`
   or `→` if it is under 40 characters; otherwise the first sentence) and then the rest in
   `--text-2`. A point is at most about 2–3 lines; longer items are split into sentences, one
   point each. Then a green **Check** box with the worked numbers (the item that starts with or
   contains `N = …`), and the complexity chips `Time O(…)`, `Space O(…)` with a small `Extra`
   label.
5. **Callouts** for `extra` items, each in its own small card with an icon and a label:
   `PICTURE IT` (purple), `REMEMBER` (yellow), `WATCH OUT` (red), `IN C++` (grey), or `EXTRA`
   (default, yellow dashed). The label always ends with `· EXTRA` when the text is not from the
   notes. The kind comes from an optional `kind` field (see section 5).
6. **Footer (fixed, as in v2.2):** Up next (with MathText), ← Back, Next step.

Type sizes: body 14.5px / 1.5, labels 11–12px bold with 1px letter-spacing, and nothing in the
panel smaller than 12px.

## 3. The stage: a big scene

With the course box gone (map rail), the stage gets everything between the rail (64px) and the
step panel (400px).

From top to bottom:
1. **Title row:** `CLASS 4 · TIME COMPLEXITY 2 · HOMEWORK` (12px, `--hl-text`), the step's short
   title (28px), and on the right a `Scene | Table` switch for diagrams that have a table view.
2. **The scene card** (white, radius 20px):
   - **Bubble bar** on top (`--ink-soft` background): bubble icon, the beat sentence (15.5px, with
     key values bold in `--ink-text`, `aria-live`), then a green Play/Pause pill and
     `‹ beat n / m ›`. The bubble is never on top of the picture.
   - **Scene:** full card width, SVG `viewBox 0 0 900 430`, `width: 100%`, on the 24px grid. A
     "How to read it" key (12px) in the top-left corner says what a row, a cube and a number mean.
   - **Counter tiles** under the scene: three cards (Outer loop, Inner loop, Total). Each has the
     live count in 28px and, only after the guess, the formula in mono 12px. Before the guess,
     Total says "guess first to see the formula".
3. **Under the card, two columns (stacked under 1180px):** Code (with the active line), and
   Variables (live values) plus "This row" (one sentence about the current row).

At 1440 × 900 the scene (not counting the bubble bar) must be at least 400px high and at least
800px wide. The objects in it must fill at least 65% of its width.

### New scene kind: `nested-rows`

Used for every two-level loop diagram, so `loop-run` with a `body` and `code-run` with
`view: "iterations"`. The old table stays available under the `Table` switch.

- **Picture:** an isometric floor. Each **row** is one value of the outer variable, with an
  `i=…` tile at the start (current row: `--ink` with white text; done: `--ink-soft`; not yet:
  white at 45% opacity). Each **cube** is one round of the inner loop and carries the inner
  variable's value before the update (mono 11px on its top). Paper cubes are ruled and the
  current cube is purple. Cubes drop in (0.45s), with no motion under reduced motion.
- **Beats:** `row` (the outer check is true and the inner variable resets), `cube` (one inner
  round), `end` (the inner check is false), `done` (the outer check is false). Each beat has its
  bubble sentence, its active code line (from codeSync), and its Variables and "This row" text.
- **Limits:** at most 10 rows. More than 10 rows → show the first 8, a "⋮" row, then the last
  one, and say so in the bubble. More than 12 cubes in a row → stack them in towers of 5.
- **Golden tests** (outer / inner / total):
  | step | args | result |
  |---|---|---|
  | class-04 n1 | | 4 / 12 / 16 |
  | class-04 n4 | | 4 / 10 / 14 |
  | class-04 n8 | N = 16 | 5 / 31 / 36 |
  | class-04 hw1 | N = 16 | 9 / 36 / 45 |
  | class-04 hw2 | N = 3 | 8 / 36 / 44 |
  | class-04 hw3 | N = 4 | 4 / 30 / 34 |
  | class-04 hw4 | N = 5, k = 2 | 5 / 55 / 60 |

## 4. Interaction details

- Play/Pause, ‹ ›, and the keys ←/→ (step) and Space (play). Speed 0.5× / 1× / 2× in a small menu
  next to Play.
- The counter tiles' formulas and the Why list unlock together when the reader guesses (or presses
  "Show answer", which counts as a guess).
- Under 1100px: the step panel goes under the stage (v2.2 rule). The Guess first card stays inside
  the step panel.

## 5. Content: turn long text into points (Extra text only)

- **Never change the mentor's `notes` lines.**
- Add an optional `kind` to `extra` items: either a string (as now) or
  `{ "text": "…", "kind": "picture" | "remember" | "watch" | "cpp" | "extra" }`. The loader accepts
  both forms.
- For Classes 0–6.5, go through `intro`, `answer[]` and `extra[]`, which are all Extra text:
  - split any item over ~200 characters into separate items, one idea each;
  - make sure each `answer` item starts with a short lead ending in `:` (or `→`);
  - give each `extra` item the `kind` that fits.
  Keep the meaning exactly, and keep every number. Write a report `docs/content-v2-4-diff.md` with
  every changed item (before → after) for review, and **do not change** golden values.
- Add a content check: an `intro` over 120 characters, or an `answer`/`extra` item over 220
  characters, fails the check.
