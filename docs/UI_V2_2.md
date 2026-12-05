# UI v2.2: light "paper" theme, course map rail, Next always in view (spec)

Amends docs/UI_V2.md and docs/UI_V2_1.md. Where they disagree, **this file wins**.
Reference design: `design/lesson-screen-v2-2.dc.html` (open it in a browser; click MAP, the
class tabs, the ✕, Play, and the rows of the Iteration budget).

Feedback from Anahadh, his mentor and friends (2 screen recordings + 2 screenshots, 5 Dec):
1. Clicking a class or a section in the course sidebar scrolls the whole sidebar (or page) to the
   bottom.
2. To go to the next step you have to scroll down the long right column to find the Next button.
3. The course sidebar should hide and appear only when needed, with something new, not the usual
   hamburger / YouTube-style collapse.
4. With the sidebar hidden, the screen should give the space to the lesson; the step panel should
   be wider and not a long thin rectangle.
5. The dark theme feels heavy and makes the page look crowded. Make it light.
6. Some animation boxes have a lot of empty space (e.g. Class 3 "What is a logarithm?"): the box
   should fit its content, but not shrink so much that it looks broken.

## 1. Light "paper" theme (the default)

Replace the dark tokens with these. Keep the dark tokens as an optional "Night" theme (a small
moon toggle in the header menu; default = light; remember the choice).

| Token | Light value | Use |
|---|---|---|
| `--bg` | `#F6F4EE` | Page: warm paper |
| `--panel` | `#FFFFFF` | Cards, stage, step panel, map card |
| `--panel-2` | `#F3F1FA` | Tiles, chips, inputs |
| `--code-bg` | `#FBFAFE` | Code panel body |
| `--line` | `#E6E3EE` | Card borders |
| `--line-2` | `#DCD8E8` | Control borders |
| `--grid` | `#EEEBF3` | Graph paper on the stage |
| `--text` | `#1E1B2E` | Body, headings |
| `--text-2` | `#4A4660` | Secondary text |
| `--muted` | `#6B6880` | Labels, captions, line numbers (5.4:1 on white) |
| `--ink` | `#6A58E6` | Primary purple (filled buttons with white text: 5.1:1) |
| `--ink-soft` | `#EFEBFF` | Current row, bubble background |
| `--ink-text` | `#4B3DC4` / `#3C2F9E` | Text on ink-soft |
| `--hl` | `#9BE15D` | Green fills only (Play, ✓ badges, progress); text on it `#10200A` |
| `--hl-text` | `#3B7F1A` / `#2F6B12` | Green text (eyebrows, "works") |
| `--hl-soft` | `#E3F6D3` / `#EEF8E5` | Green tints |
| `--bad` | `#F2665A` | Red fills, rims |
| `--bad-text` | `#B3261E` | Red text |
| `--bad-soft` | `#FDE8E5` | Red tints |
| Scene paper | `#F6F4FF` tops, ruled faces `#C9C1F5` / `#A99CF0` | Cubes stay as they are |
| Slab sides | `#E2DEEC` / `#ECE9F4` with ruled lines `#CFCADF` / `#D8D3E5` | Trays, tracks, memory |
| Shadow under scenes | `#1E1B2E` at 7% | |

- The darker scene greys from UI_V2 are replaced as above; cubes keep their paper and red
  looks.
- Green is never used for small text on white (too light): use `--hl-text`.
- Cards may have one soft shadow on the map card only (`0 18px 48px rgba(30,27,46,.14)`): it
  floats over the page. Everything else stays flat.
- axe: 0 contrast errors in both themes.

## 2. The course map rail (replaces the course sidebar)

No hamburger, no collapsing panel. The left edge holds a slim **index-tab rail** (76px), like the
coloured divider tabs of a ring binder:
- Top: a **MAP** button (map icon + "MAP").
- Then one **tab per class**: "0", "1", "2", "3", "3.5", "4", "5", "6", "6.5" … (Space Grotesk,
  bold). Done classes: white tab with a green left edge and a small green ✓ badge. Not started:
  white tab with a grey edge, muted number. **The current class's tab sticks out** (wider, purple
  fill, white number) and shows a small **progress ring** of the class (it moves with the beats).
- Bottom: "press M".
- Hovering a tab (or focusing it) slides it out 10px and shows a tooltip with the class title.
- Clicking a tab (or MAP, or pressing **M**) opens the **map card**: a white floating card next to
  the rail (360px wide, soft shadow, 18px radius) that **overlays** the page, it does not push
  the lesson. Content: eyebrow "CLASS 6", the class title, its progress bar with "6 / 18 steps",
  then the sections (title + done/total); the current section is open showing its steps (✓ seen,
  number on purple = current, grey = not seen). Clicking another section opens it; clicking a
  step opens that step and closes the card.
- The card closes with ✕, Esc, M, or a click outside. Focus is trapped inside while open and
  returns to the tab that opened it.
- Opening the card animates it from the tab (scale 0.96 → 1 and fade, 180ms; reduced motion:
  instant). Switching tabs while open swaps the content (fade 120ms).
- Courses with more classes than fit: the rail scrolls on its own; the current tab is kept in
  view.
- Phones: the rail becomes a bottom bar with "MAP · Class 6 · Step 8 / 18"; the map card opens as
  a bottom sheet.

### The scroll bug (feedback 1)
Opening or closing a class / section / step must **never scroll the page or the rail**. Remove
any `scrollIntoView` on click. The only automatic scrolling: when the map card opens, its own
list scrolls (inside the card, `block: "nearest"`) so the current step is visible. Test: click
every class, section and step in the map with the page scrolled to a middle position; the page's
`scrollY` and the rail's `scrollTop` never change.

## 3. Wider step panel, Next always in view

The step panel is a fixed-width column (400px) on the right, **sticky** under the header, as tall
as the window (`height: calc(100vh − header − 32px)`). Three parts:
1. **Header** (fixed): "STEP 8 / 18", the tag chip, the title (Space Grotesk 24px), and the small
   Bookmark / Review / My notes icon buttons in one row (icons with tooltips, not three big
   buttons).
2. **Body** (scrolls inside the panel): text, callouts (Picture it / Notice / Careful), the notes
   lines, Extra boxes, the "Read the theory" link, "Practise this". (The live state panel is
   **not** here: see section 5.)
3. **Footer** (always visible): "Up next" label + "Shift + →" hint, then "← Back" and a wide dark
   **Next** button ("Next: Importance of constraints" with a green → circle). On the last step
   of a class it reads "Finish Class 6 ✓".
The page itself no longer needs to scroll to reach Next. On screens < 1100px the panel goes
under the stage and its footer becomes a sticky bar at the bottom of the window.

## 4. The stage fits its content

- With the course sidebar gone, the stage is `flex: 1` between the rail and the step panel.
- The stage's height follows its content: scene + lane + controls. It has a **minimum height of
  420px** and the scene area a minimum of 320px; content smaller than that is **centred
  vertically** in the scene area (so a 3-line derivation sits in the middle, not at the top with
  a big empty block under it).
- Maximum: the window height minus header; taller content scrolls inside the scene area.
- Small diagrams are drawn at a comfortable size (derivation lines 26–34px, centred block,
  max width 640px), not stretched.
- The controls bar stays at the bottom of the stage card.

## 5. The live state panel lives in the animation lane

This **reverses** UI_V2_1.md section 2 ("The Variables panel moves to the live state panel in the
step column"). Anahadh: having Variables under the step text is inconvenient; it belongs next to
the animation, under the code box, as in the design.

- The stage lane order is: **bubble → result card → figure tiles → code panel → live state
  panel**. Same 280px width as the lane, same card style as the code panel (white, 1px border,
  14px radius, a small header row with the title on the left and the context on the right).
- What the live state panel shows depends on the diagram, one component for all:
  - code-run / loop-run / factor-scan: **Variables** (each variable with its value; arrays as rows
    of cells with indexes; changed values flash, old value struck through);
  - tray: **Iteration budget** (rows you can click to load a case);
  - memory scene / space-tally: **Memory** (input / output / extra bytes);
  - function calls: **Call stack** (one box per call, newest on top);
  - machine / race / range-meter: their counters.
  A diagram with nothing to show has no panel (the lane just ends after the code panel).
- Long lists scroll inside the panel (max 260px high); the panel never pushes the controls bar
  out of view.
- Below 880px the lane goes under the scene, so the panel is still directly under the code.
- Test: on Class 6 sum4 (code-run), tle-try (tray) and sc-maxarr (memory) the panel is inside the
  stage card, below the code panel, and not in the step panel.

## 6. Done when
- Light theme everywhere (home, lesson, theory, practice, playground); Night theme optional.
- No sidebar; the rail + map card work by mouse, keyboard (M, Esc, Tab, Enter, arrows in the list)
  and touch.
- Clicking anything in the map never scrolls the page or the rail.
- Next is visible without scrolling on every step at 1440 × 900 and 1280 × 720.
- Class 3 "What is a logarithm?" and Class 0 "Today's content": no empty block bigger than 120px
  inside the stage; the content is centred.
- The Variables / Iteration budget / Memory panel sits under the code box in the stage on
  every step that has one.
- Screenshots match `design/lesson-screen-v2-2.dc.html` at 1440 × 1080: same layout, colours,
  rail, map card, lane order and step panel. Anahadh wants the app to look like this design.

## 7. How the app does it (implementation notes, Part 23)

- **Themes** (`src/styles/tokens.css`): `:root` holds the light "paper" values; `:root[data-theme='night']`
  holds the dark ones. `src/lib/theme.ts` + the moon button in the header; `index.html` applies the
  remembered theme (`dsa-notebook:theme:v1`) before the page draws. Green text uses `--hl-ink`
  (`#3B7F1A` on light); text on cube / cell paper uses `--on-paper` in both themes.
- **Map rail** (`src/components/layout/CourseRail.tsx`, `src/styles/v22.css`): the rail is sticky;
  the map card is absolutely positioned next to it (overlays the page; a bottom sheet on phones).
  Nothing calls `scrollIntoView`; focus moves with `preventScroll`; the card's own list is scrolled
  with `scrollTop`. Test: `tests/e2e/shell.spec.ts` (scrollY and the rail's scrollTop unchanged
  after every class tab, section and a step; keyboard-only run).
- **Step panel**: header (count, tag, title, icon tools: the words stay their accessible names),
  scrolling body, footer with "Up next", ← Back and the dark Next (green →); "Finish Class N ✓" on
  the last step. Test: `tests/e2e/v22.spec.ts` (Next on screen on every step at 1440 × 900 and
  1280 × 720).
- **Live state panel in the lane** (`AnimatedDiagram`): Variables on code steps, else the scene's
  panel (Iteration budget, Memory, Loop state …), max 260 px with its own scroll.
- **Stage fits its content**: min 420 px; the scene area min 320 px with its content centred; at most
  the window (StageCard sets `--body-max` for the scene and the lane, which scroll inside beyond
  it). A "guess first" run that is still hidden is a 140 px placeholder card. Test: the stage-fit
  check in `tests/e2e/v22.spec.ts` (≤ 120 px empty above / below, every step at 1440 × 900).
