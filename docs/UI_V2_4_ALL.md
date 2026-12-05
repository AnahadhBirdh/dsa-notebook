# UI v2.4 everywhere: every class, every step, every new class

UI_V2_4.md showed the new lesson screen on Class 4 Homework 1. **It is now the only lesson
layout.** Every step of every class (0, 1, 2, 3, 3.5, 4, 5, 6, 6.5 and every class added later)
uses it. No step may fall back to the old layout. Where this file and an earlier UI file disagree,
this file wins.

Reference: `design/lesson-screen-v2-4.dc.html` and `design/screenshots-v2-4/` (from Part 25).

---

## 1. One layout for every step

Every step is built from the same parts. A part with nothing to show is **left out**: no empty
boxes and no placeholders.

**Stage (middle):**
1. Title row: `CLASS N · <lesson title in caps> · <TAG>`, the step title, and a `Scene | Table`
   switch (only when the diagram has a table view).
2. Scene card:
   - **Bubble bar:** the narration for the current frame, Play/Pause and `‹ frame n / m ›`, plus
     speed. Static diagrams show the bubble without the controls.
   - **Scene area:** full card width; at 1440 × 900 at least 800 × 400px. The content fills at
     least 65% of the width or 70% of the height (centred). There is a **How to read it** key
     (top-left, 12px, 1–3 lines) on every animated scene.
   - **Counter tiles:** 0–3 tiles from the diagram (see the table in section 2). Formulas or
     answers on a tile stay hidden until the step's Guess first is answered.
3. Under the card, two columns (stacked under 1180px): **Code** (with the active line) and
   **Variables / This row**. These appear only when the step has `code`. Without code, the scene
   card is the whole stage.

**Step panel (right, 400px), in this order:** header (step n / m, tag, icon buttons, title,
intro) → From the notes → Guess first (if `interaction`) → Why (if `answer`, after the guess) →
callouts (`extra`, by kind) → complexity chips (if `complexity`) → fixed footer (Up next, Back,
Next).
- `poll` / `poll-reveal` interactions use the same option cards as Guess first.
- `extraOnly` steps: From the notes is replaced by a yellow "This whole step is Extra, not from the
  class notes" card.
- Review mode outlines (reviewFlag and so on) keep working in the new panel.

## 2. Every diagram type in the new stage

The existing diagram data stays the same. Only how it is drawn changes. **3D** means the
isometric paper-cube look (ruled faces, `--ink` for the current item, red only for TLE or errors),
as in the v2.4 design. **Flat** means a 2D drawing scaled up to fill the scene area, with type no
smaller than 16px (derivation lines 22–30px).

| Diagram type | Scene in v2.4 | Counter tiles | How to read it (default) |
|---|---|---|---|
| `loop-run`, one loop | 3D `loop-machine` (tiles for each value, the variable as a cube walking along, a halving/doubling bar for `/2` `*2`) | Iterations · current value · stop check | one tile = one value of {var}; the cube = {var} now |
| `loop-run` with `body`, `code-run` view `iterations` | 3D `nested-rows` (UI_V2_4 §3) | Outer · Inner · Total | one row = one value of {outer}; one cube = one round of the inner loop |
| `code-run` view `trace` | 3D `memory` boxes: one slab per variable, value on top, flashing when it changes; with `callStack: "boxes"` the call-stack scene (boxes stacked, newest on top, green on return) | Line · Steps · Output (if any) | one box = one variable; the top box = the function running now |
| `factor-scan` | 3D number strip: tiles 1…n, `i` cube walks, factor tiles rise and turn green; pairs mode links i and n/i with an arc, tiles above √n faded | Iterations · c · i | a green tile = a factor |
| `factor-columns` | 3D columns of cubes, one column per number, the common factors lifted with a green band | (result tile if `result`) | one column = the factors of one number |
| `factor-pairs` | flat arcs or table, scaled to fill | Pairs found | an arc joins two partners |
| `space-tally` | 3D memory cells (1 cube = 4 B; red = input/output, blue = auxiliary), rows per declaration | Aux bytes · Total · Big O | one cube = 4 bytes |
| `tle-check`, `time-compare` | 3D `machine` tray (1 s = 10⁸ iterations), one row per algorithm; `time-compare` uses its log-scale bars in the tray lane | Iterations · Time · Verdict | tray = 1 second |
| `stack` | 3D stack of plates (slabs) in an open box | Size · Top | the top plate is the last one in |
| `graph-fire` | flat map scaled to fill, fire glow as now | Time · Blasted | a red halo = blasted |
| `growth-chart`, `order-ladder`, `term-share` | flat charts filling the card, axis labels 14px or more | the probe values / shares | — |
| `derivation` | flat, lines 22–30px, centred, one line per frame | — | — |
| `pair-sum`, `power-ladder` | flat, large boxes and bars | Sum / Power | — |
| `number-line` | flat, large tokens | — | — |
| `card-sort`, `grouping`, `env-compare`, `trace-table`, `agenda`, `module-map`, `timeline`, `syllabus`, `io-box`, `poll` | flat, scaled to fill the card | — | — |
| `algo-race` | two 3D strips side by side | Rounds A · Rounds B | — |

If the code uses a diagram type that is **not** in this table, stop and tell me the type, so I can
add a row. Do not invent a look for it.

## 3. Learn layers (`src/learn/*.json`)

The learn scenes (loop-machine, race, machine, range-meter, memory, tray) already follow this look.
They play inside the same scene card, and their `say` goes in the bubble bar. Checkpoints use the
Guess first option cards.

## 4. Coverage check (new, `check:v24`)

For every step of every lesson, at 1440 × 900, report:
- the scene it uses (from the table), and **fail** if it uses the old layout or has no scene;
- the scene area size (fail under 800 × 400) and the fill ratio (fail under 65% width and 70% height);
- the overflow count from `check:overflow` (fail if above 0);
- whether each panel part is present or correctly left out (fail on an empty box).

Write the report to `docs/v24-coverage.md`: one row per step, grouped by class, with ✓/✗. It must
be all ✓ before deploy. When a new lesson file is added, `check:v24` runs on it automatically
(`npm test` includes it).
