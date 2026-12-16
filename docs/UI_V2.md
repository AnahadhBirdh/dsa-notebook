# UI v2: "the notebook lab" (spec)

The app's new look. The reference is the approved design, `design/lesson-screen.dc.html` (made
on a design canvas and edited by hand by Anahadh). Open it in a browser to see it: it is a
plain HTML file with a small template runtime, so read it for **layout, colours, sizes and
motion**, not as code to copy. Where this spec and the file differ, the file wins for looks and
this spec wins for behaviour.

Inspired by the feel of Algo Lab (a 3D scene in the middle, a step card with "Next: …", a live
state panel, a step strip), but with its own identity: **a notebook at night**. Purple ink and
highlighter green from the mentor's notes, graph paper, and cubes made of ruled notebook paper.
Do not copy Algo Lab's colours, cube style or layout details.

## 1. Tokens (`src/styles/tokens.css`, CSS custom properties)

| Token | Value | Use |
|---|---|---|
| `--bg` | `#0E1016` | Page background |
| `--panel` | `#13151E` | Cards, sidebar, stage |
| `--panel-2` | `#171A24` | Inner tiles, inputs, chips |
| `--code-bg` | `#0B0D13` | Code panel body |
| `--line` | `#1F2230` | Card borders, dividers |
| `--line-2` | `#262A3A` / `#2E3245` | Control borders |
| `--grid` | `#1C1F2C` | Graph-paper lines on the stage |
| `--text` | `#E7E5F2` | Body text |
| `--text-strong` | `#F6F4FF` | Headings on cards, values |
| `--text-2` | `#C8C5D8` / `#B8B5C9` | Secondary |
| `--muted` | `#8E8BA3` | Labels, captions (5.5:1 on `--panel`) |
| `--faded` | `#85829B` | "Not started", "Coming next", line numbers. The design file uses `#6F6C84` / `#55526A` / `#4A475E` there, which fail contrast (2.2–3.6:1): use `--faded` instead (4.7–5.2:1), it looks the same at a glance |
| `--ink` | `#7C6CF0` | Primary: purple ink (buttons, current step, bubble border, pointer) |
| `--ink-soft` | `#1D1838` | Current-row / bubble background |
| `--ink-text` | `#B9AEFF` / `#C9C1FF` / `#DCD6FF` | Text on ink-soft |
| `--hl` | `#9BE15D` | Highlighter green: "works", done, Next button, brand word |
| `--hl-soft` | `#1E3515` / `#172014` | Green tints (pills, "Picture it" box) |
| `--hl-text` | `#B7EF8A` / `#D9F5C4` | Text on green tints |
| `--bad` | `#F2665A` | TLE, errors, overflow |
| `--bad-soft` | `#3A1714` | Red tints |
| `--bad-text` | `#FFB4A8` | Text on red tints |
| `--paper` | `#F6F4FF` / `#ECE9FA` | Cube tops, tray top |
| `--ruled-1` | `#C9C1F5` + line `#8D7FE8` | Cube left face (ruled pattern) |
| `--ruled-2` | `#A99CF0` + line `#6E5FD6` | Cube right face (ruled pattern) |

Fonts (Google Fonts, `display=swap`): **Space Grotesk** 500/600/700 for headings, titles and big
numbers; **Inter** 400/500/600 for body and UI; **JetBrains Mono** 400/500 for code, counts and
iteration numbers. Radii: 8–10px controls, 12px tiles, 14–16px cards, 18px the stage, 999px
pills. Borders are 1px. No gradients, no drop shadows (the only shadow is the soft ellipse under
the 3D tray). Kbd keys: 1px border with a 2px bottom border.

Colour meaning is fixed everywhere: **purple = where you are / the guide**, **green = done /
works / next**, **red = TLE / error / overflow**. Every colour that carries meaning also has a
word or an icon (✓, !, "TLE"), never colour alone.

Light theme: not now. The design is dark-first; add a light theme later only by swapping tokens.

## 2. App shell

Header (one row, wraps on small screens): logo tile (purple square with a notebook icon) +
"DSA **Notebook**" ("Notebook" in green), a spacer, the main nav (Lessons · Practice ·
Playground · Theory · My Notes; active = filled purple pill with dark text), the Learn / Revise
segmented switch, and "Ask Notebook AI · AI helper" as a green-outlined button.

Below: three columns with 20px gaps and 24px page padding.
1. **Course sidebar** (220–260px): "Course" + "n of 64 classes"; module label in small caps
   ("MODULE 1 · FOUNDATIONS"); one row per class with a status dot (done = filled green, current =
   purple ring on an ink-soft row, not started = grey ring); "COMING NEXT" lists the later
   modules greyed out; a progress bar (green) with "52 / 409 steps".
2. **Lesson column** (grows): the **stage card** and the **step strip** under it.
3. **Step column** (280–360px): the **step card** and the **live state panel**.

Below 1100px the step column goes under the lesson column; below 760px the sidebar becomes a
drawer (button in the header) and everything is one column. The stage keeps its full width; the
bubble lane moves under the scene (LEARN_MODE.md rule) below 900px.

## 3. Stage card (lesson column)

- Top: eyebrow "CLASS 6 · TIME COMPLEXITY 4" (green, small caps, letter-spaced), the section title
  as `h1` (Space Grotesk 34px, −0.6px tracking), and the See it / Notes view switch on the right.
- Middle: the **scene** (left, grows) and the **narration lane** (right, ~230px):
  1. the dialog bubble: ink-soft background, purple border, 16px radius, a small tail on its left
     edge, a 26px purple speaker icon + the `who` label, **beat dots** on the right (current beat
     is a longer 16px pill, done beats light purple, later beats dark), then the narration text;
  2. a **result card**: a round icon (✓ green / ! red) + verdict in Space Grotesk + a small line
     ("judged against the 1 s limit");
  3. two **figure tiles** (small caps label + mono value), e.g. ITERATIONS and TIME;
  4. the **code panel**: editor look (tab label like "O(N²) · fun.cpp", a pulsing green
     "running" dot, line numbers, highlighted running lines with a purple left bar, "Open in
     Playground →" footer link).
  The dashed purple pointer line goes from the bubble's tail to its anchor in the scene and ends
  in a dot (LEARN_MODE.md "The dialog bubble"). Compute its start from the bubble's real
  position on screen (ResizeObserver), so it always touches the tail at any width.
- Bottom (separated by a line): ◀ button, "Next beat" (purple), "Beat n of 4", spacer, Speed
  0.5× / 1× / 2× segmented control.

## 4. Step strip (under the stage)

Header: section name (Space Grotesk 15px), a green pill "4 of 5 done", and kbd ← → "move between
steps". Then a **segmented progress bar**, one segment per step (done = green full, current =
purple filling with the beats, later = empty). Then a row of **step cards** (6 columns: the
section's steps plus a faded "NEXT SECTION" card): a 24px number tile (✓ on green for done,
number on purple for current), a tag (SEEN / YOU ARE HERE / NEXT SECTION) and the title. The
current card is ink-soft with a purple border and `aria-current="step"`. More steps than fit:
scroll horizontally with snap, current card kept in view.

## 5. Step column

**Step card**: "STEP 8 / 18" + tag chip (TRY IT / CONCEPT / EXAMPLE … in purple tint), title
(Space Grotesk 22px), body text, then a callout box: **Picture it** (green tint, bulb icon) for
analogies, **Notice** (purple tint) for observations, **Careful** (red tint) for traps. These map
to existing content: the first `extra` line that is an analogy → Picture it; others stay in the
Extra box below (Extra boxes keep their label). Buttons: "Back" (outline) and a wide green
"Next: {next step title} →". Under them, the "Read the theory: {title} · n min" link.

**Live state panel** (title + context, e.g. "Iteration budget · N = 10⁵"): rows that can be
clicked to load a case into the scene (mono label, mono value, verdict pill). For other scenes the
panel shows that scene's state: Variables for code-run/loop-run, "Memory" for the memory scene,
"Call stack" for functions, and so on (one panel component, rows supplied by the diagram).

## 6. The 3D scene look (all scenes)

- Stage background: graph paper (26px squares, `--grid` lines) on `--panel`.
- **Isometric** projection: x = (i − j)·18, y = (i + j)·9 (tile 36×18), cube height 14, cubes
  inset to 78% of a tile so gaps show. Draw back to front: sort by i + j, then by layer.
- **Cubes are notebook paper**: top `--paper`, left and right faces filled with ruled-line
  patterns (`--ruled-1`, `--ruled-2`), 0.8px purple edges. "Bad" cubes (overflow, error) are red:
  top `#FFC9BF`, faces `#F2665A` / `#C8443A`, edges `#8F2D25`.
- **Platforms** (trays, memory banks, arrays): dark slab sides with faint ruled lines, a paper top
  with a grid; the rim turns red when the scene is in an error state. A soft dark ellipse under it.
- **Leader chips**: pill labels (dark fill, coloured border, pulsing dot, mono text) joined to
  their target by a curved line ending in a dot. Green when fine, red when not.
- **Instruments**: a round stopwatch (8px ring that fills, green → red past the limit, value in
  Space Grotesk, "of 1 s" under it), counters, keys ("1 cube = 10⁶ iterations").
- Motion (CSS, transform/opacity only, 60 fps):
  - cubes **drop** in: from 70px above, 550ms, `cubic-bezier(.2,.9,.25,1.15)` (a small bounce),
    staggered 9ms per cube, max delay 1.1s;
  - ghosts/outlines **rise** 30px with a fade, 600ms;
  - live dots **pulse** (opacity 1 → .35, 1.6s loop);
  - the stopwatch ring and bars ease over 900ms;
  - `prefers-reduced-motion`: no drop, rise or pulse; show the end state.
- Performance: up to 500 cubes per frame. Render the scene as one SVG; precompute polygons in the
  scene's state machine; do not animate layout properties.

The five Learn-mode scene kinds (LEARN_MODE.md) are drawn in this language:
- `loop-machine`: the track is a row of paper tiles on a slab, the loop variable is a purple
  token cube that hops tile to tile, the gate is an arch over the track that flashes green / red,
  the body is a paper block that stamps down, the counter is a stack of small cubes.
- `race`: one slab lane per loop; each iteration drops a cube into its lane; the N dial is a
  leader chip.
- `machine`: the CPU is a cube with a clock face; instruction chips are small cubes assembling
  into one iteration block; the timer is the stopwatch; the verdict uses the result card.
- `range-meter`: int and long long are two trays of different sizes; the sum is a stack of cubes
  that either fits or spills red over the rim; the odometer is a row of digit cubes that roll.
- `memory`: RAM is a long slab of cells; each variable drops in as cubes (int = 1, long = 2,
  array = N), coloured by zone (input/output red-tinted paper, aux paper).

## 7. New scene kind: `tray` (the approved design's scene)

"Will it fit in one second?" A tray of 10 × 10 places = 10⁸ iterations = 1 second; each cube =
10⁶ iterations.
- params: `n` (shown, e.g. 100000), `cases: { label, expr }[]` (math expressions)
- state per case: `iterations = expr(n)`; `cubes = clamp(round(iterations / 10⁶), 1, 100)`;
  `trays = iterations / 10⁸`; `layers = trays > 1 ? 4 : 1` (the extra layers are drawn red, two
  solid and two fading, plus 3 dashed ghost trays rising, and the chip "× {trays} trays");
  `seconds = iterations / 10⁸`; `fill = trays × 100 %`; verdict by the `machine` rule
  (< 0.5 s works, ≤ 1 s might fail or pass, > 1 s TLE).
- display: iterations: an exact power of ten as 10ⁿ, else 3 significant digits as "m × 10ⁿ"
  (1.66 × 10⁶); fill "%": one decimal below 10%, else whole number with separators ("0.1% full",
  "1.7% full", "32% full", "10,000% full"); seconds: 2 significant digits ("0.001 s", "0.017 s",
  "0.32 s", "100 s").
- trays: a whole number when ≥ 1 ("100").
- anchors: `tray`, `newest` (top of the last cube), `stopwatch`, `overflow`, `key`
- actions: `load {case}` (cubes drop in), `focus`, `pause`
- placeholders: `{label}`, `{iterations}`, `{cubes}`, `{fill}`, `{seconds}`, `{verdict}`, `{trays}`
- The live state panel lists all cases; clicking a row runs `load` for it.
Golden values for Class 6 step tle-try with n = 10⁵ (cases O(N), O(N log N), O(N√N), O(N²)):
iterations 10⁵ / 1.66 × 10⁶ / 3.16 × 10⁷ / 10¹⁰; cubes 1 / 2 / 32 / 100; fill 0.1% / 1.7% / 32% /
10,000%; seconds 0.001 / 0.017 / 0.32 / 100; verdicts works / works / works / TLE.

## 8. Existing diagram types

All 2D diagram types keep working, restyled with the tokens: graph-paper background, paper cards
for rows, purple for the current item, green for results, red for errors, Space Grotesk for big
numbers, JetBrains Mono for values. The dialog bubble, lane, pointer line and controls are the
same component for all of them. Code panels everywhere use the editor look from section 3.

## 9. Done when
- Every page uses tokens only (a lint rule flags raw hex colours outside `tokens.css` and scene
  palettes).
- Lesson screen at 1440 × 1080 matches `design/lesson-screen.dc.html` (Playwright screenshot of
  Class 6 step tle-try, beats 1 and 4, side by side with the reference).
- Contrast: every text/background pair ≥ 4.5:1 (≥ 3:1 for ≥ 24px), checked by axe.
- Keyboard: ← → move steps, Space plays/pauses, every control reachable by Tab with a visible
  2px purple focus ring.
- 375px: one column, nothing cut off, the scene readable (it scales), the lane under the scene.

Golden file: `tests/scene-golden.json` now also has `class-06/tle-try` (the tray scene, 5 beats,
one checkpoint). `src/learn/class-06.json` gains that scene on step tle-try.

## 10. How the app does it (implementation notes, Part 21)

- **Tokens**: `src/styles/tokens.css` only. `npm run lint` runs `scripts/check-colors.ts`, which
  fails on a raw hex colour anywhere in `src/` outside `tokens.css` and `src/scenes/**/palette.ts`.
  The older token names (`--ink-blue` for the notes, `--extra-*`, `--guide-*`, `--yn-*`,
  `--review-*`) are kept with dark values, so the notes, the guide, Extra and "Your notes" still
  look different from each other.
- **Callouts** (section 5) come only from `extra` lines, word for word, and keep the "Extra — not
  from class notes" label: the first extra line of a step tagged `ANALOGY` → Picture it; an extra
  line starting with "Notice" → Notice; one starting with "Careful" → Careful
  (`src/lib/callouts.ts`). Everything else stays in the Extra box.
- **Live state panel**: each scene kind supplies its rows (`src/scenes/panels.ts`); the tray's rows
  load their case. Code steps keep their Variables panel next to the code (the Sync rule), not in
  the step column.
- **Result card + figure tiles** in the lane: scenes with a verdict (`machine`, `tray`).
- **The tray's code panel**: the design shows a `fun.cpp` per case; that code is not in the class
  notes for step tle-try, so the app does not show it (rule 3: no invented content).
- **Sidebar**: "Coming next" lists the course roadmap's later items (Class 0 · page 5);
  `ROADMAP_ITEMS_TAUGHT` in `src/config.ts` says how many the classes so far teach.
- **Pointer**: starts at the centre of the bubble's tail (re-measured on resize, scroll, layout
  changes and every beat); inside 3D scenes the dot marks the anchor (no outline box).
- **3D kit**: `src/scenes/iso/iso.ts` (geometry, pure) + `src/components/scenes/iso/IsoKit.tsx`
  (drawing) + `src/styles/iso.css` (colours, motion). Scene states are unchanged (the golden file);
  polygons are computed from the state in each scene component (`useMemo`).
