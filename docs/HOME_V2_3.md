# Home v2.3: the rotating animation showcase

Builds on the home page from `docs/UI_V2_2.md` section 6 (Part 23, Phase 91). Everything on the
home page stays as built in Phase 91 **except the hero's right-hand box** (the "Try it" card with
the 1-second tray). That box becomes a showcase: it plays five animations in turn, and each one
has its notes next to it in three views. Where this file and UI_V2_2.md section 6 disagree, this
file wins.

Reference design: `design/home-v2-3.dc.html` (source for exact colours, sizes and wording; never
import it). That file needs the design canvas to run, so **opening it straight in a browser will not
look right**. The pictures in `design/screenshots/` show exactly how the box must look:
`hero-<scene>-<view>.png` for scenes 1–5 (tray, loop, halving, nested loops, call stack) in the
views notes / code / plain. Note: the notes font in these pictures is a fallback; the real page uses
Caveat. Compare the finished page with the screenshots side by side.

---

## 1. Hero layout

- Left column (badge, heading, text, buttons, numbers): `flex: 0 1 420px`. The heading is 56px
  (was 60px). Nothing else in the left column changes.
- Right column: the showcase card, `flex: 1 1 640px`, white, 1px `--line`, radius 24px, padding
  14px 16px 16px.
- From top to bottom, the card contains:
  1. **Tab row:** five scene tabs, a flexible gap, then the pause/play button.
  2. **Title row:** the scene title (11.5px, bold, letter-spacing 1.1px, `--hl-text`), a gap, then
     the notes-view switch.
  3. **Body:** two columns, `minmax(0, .82fr) minmax(0, 1.18fr)`, gap 12px. Left is the notes
     panel; right is the animation (SVG `viewBox 0 0 520 300`, radius 14px, `--code` background
     with the 22px grid). Under the tray scene only, the algorithm and N switches sit below the
     animation.
  4. **Speech bubble:** `--ink-soft` background with the bubble icon. It holds the sentence for
     the current beat (`aria-live="polite"`) and an "Open lesson →" link on the right that goes to
     the scene's lesson step.
- The body row has a fixed height of 320px (the notes panel never makes the card taller); the row
  under the animation keeps 54px for the tray controls in every scene, and the bubble text keeps
  room for two lines, so the card height never changes between scenes.
- Under 1100px: the left column goes on top and the card takes the full width.
- Under 720px: the notes panel goes **under** the animation, the tab row scrolls sideways (no
  wrapping), and the bubble's link moves to its own line.

## 2. The five scenes

All scenes use the light scene palette from UI_V2_2 section 1 (paper cubes, ruled faces, red only
for TLE). Each scene is a fixed list of beats. One beat lasts 800ms.

| # | Tab label / class | Beats | What happens |
|---|---|---|---|
| 1 | 1-second tray · Class 6 | 12 | Reuses the Phase 91 tray. While auto-playing, N = 10⁵ and the algorithm steps through O(N), O(N log N), O(N√N), O(N²), 3 beats each. The dial and verdict are as before; the title row shows `WILL IT FIT IN ONE SECOND? · WORKS / MIGHT FAIL OR PASS / TLE`. |
| 2 | Loop · Class 3 | 11 | `for(int i=1; i<=8; i++)`: 8 isometric tiles on a diagonal. The `i` cube moves one tile per beat (spring easing). Visited tiles turn `--ink-soft`; the current tile has an `--ink` outline. The counter shows the iterations and `i <= 8 ✓`. When i = 9 the cube steps off the end, the check reads `9 <= 8 ✗` in `--bad-text`, and the count stays at 8. |
| 3 | Halving · Class 3 | 8 | `while(i > 1){ i = i/2; }` with N = 16: five rows of blocks (16, 8, 4, 2, 1), labelled `i = 16 …`. One row appears per beat (the next rows wait at 14% opacity). The current row is `--ink`; earlier rows are `--ink-soft`. The counter shows halvings 0 → 4, then `1 > 1 ✗`. |
| 4 | Nested loops · Class 4 | 19 | N = 4: a 4 × 4 grid of 52px cells labelled `i,j`, with row labels `i = 1…4` and the header `j = 1 … 4 →`. One cell fills per beat, row by row. The current cell is `--ink` with white text. The counter shows iterations and `i=… j=…`, ending with `16 = N²`. |
| 5 | Call stack · Class 6.5 | 9 (last beat held) | A stack outline (open at the top). Boxes are pushed and popped: main → area(5) → square(5), then square returns 25 (that box turns green), its box goes, area returns 25 (green), its box goes, and main gets a = 25 and prints it. The newest box is `--ink-soft` with an `--ink` border. Each box shows the call on the left and its variables on the right. The counter shows the stack depth. |

- Labels and numbers inside the animation are real text (not missing): tile numbers, `i = 16…`,
  `i,j` in cells, `i = 1…4`, the stack boxes' call and variables, and the counter card.
- The counter card (white, top right, label / big number / small check) appears in scenes 2–5.
  The tray keeps its dial instead.
- The bubble sentences in the design are the wording to use. They are written in the same style
  as the Learn mode narration (LEARN_MODE.md), with **bold** allowed.
- Numbers use the shared number formatter (`d × 10ⁿ`, `< 0.001 s`, and so on).
- Build the scenes from the Learn mode scene engine where a kind exists: `loop-machine` for scene
  2 and `memory`/call-stack boxes for scene 5. Add small `halving-rows` and `grid-fill` scene
  kinds for scenes 3 and 4 in the same engine (beats, `say`, reduced motion), so lessons can use
  them later. Do not create a separate home-only animation system.

## 3. Rotation

- Auto-play is on by default. After a scene's last beat, the next scene starts (5 → 1 wraps
  round).
- **Tabs:** `role="tablist"`. The current tab is dark (`--text` background, white text, class
  label in `#C6F59A`). The others are white with a 1px `--line`. A 3px `--hl` bar along the
  bottom of the current tab grows with the scene's progress (linear transition). Clicking a tab
  starts that scene from beat 0 and keeps auto-play as it was.
- **Pause/play button** (34px, icon ❚❚ / ▶, aria-label "Pause the animations" / "Play the
  animations"). Paused means the beats stop too: the scene freezes on its current beat. This is
  the WCAG 2.2.2 control for moving content.
- Picking an algorithm or N on the tray turns auto-play off (the reader is exploring), so the
  button shows ▶.
- Auto-play also pauses while the page is hidden (`visibilitychange`) and while the hero is
  scrolled out of view (IntersectionObserver). It continues where it stopped.
- **Reduced motion:** no auto-play, no cube drops or spring moves; each scene shows its final
  beat. Add small "‹ beat ›" step buttons next to the pause button so the reader can still step
  through.
- Keyboard: ←/→ move between tabs when a tab has focus, Space on the pause button toggles it. Tab
  order: tabs → pause → view switch → notes → scene controls (tray only) → bubble link.

## 4. Notes panel: three views

The switch is a segmented control (`Notes | Code | Plain`, `--panel-2` track, white thumb). The
chosen view is remembered in localStorage `dsa-notebook:home-notes-view:v1` and applies to every
scene.

- **Notes (default):** ruled paper. Background `#FFFEFA`, ruled lines every 30px in `#DCE4F5`, a
  red margin line `#F2A7A0` at 30px, and border `#EAE3CF`. The source label is at the top
  (`CLASS 6 · MENTOR'S NOTES`, 10.5px, bold, `--muted`). Under it come up to four note lines in
  **Caveat** 23px / 30px (load Caveat 500/700 for this panel only). The first line is in `--text`
  and the rest in `--ink-text`; the last line has a `--hl-soft` highlight. Lines "write in" from
  left to right (clip-path, 1s, staggered 250ms) each time the scene changes; with reduced
  motion they appear at once.
- **Code:** monospaced 12.5px / 24px with line numbers. The line the current beat is on gets
  an `--ink-soft` background and a 3px `--ink` left bar, so it moves along with the animation.
- **Plain:** the label `IN PLAIN WORDS` and three numbered sentences (an `--ink-soft` 22px number
  chip, then 13.5px `--text-2`).

**Content rule (important):** the Notes view must show **the mentor's real note lines** from the
lesson step the scene is based on, never text made up for the home page. `docs/home-showcase.json`
lists, for each scene, the lesson and step to take the lines from (the first heading line plus up
to three more lines; keep them short). Where a step id is `null`, find the step in that lesson
whose notes match the topic, fill in the id, and say which one you picked in your report. The
`fallbackNotes` lines are only used if no matching step exists; then the label reads
`CLASS N · SUMMARY (EXTRA)` instead of `MENTOR'S NOTES`.
- The Code view uses the step's code where it has some. Scene 5's `square`/`area` example is
  Extra unless Class 6.5 has its own call-stack example. If it does, use the mentor's code and
  adjust the beats to match.
- The Plain view sentences are Extra by nature and do not need a label.
- The "Open lesson →" link opens that step.

## 5. Done when

- [ ] The hero's right box rotates through the five scenes; the tabs, progress bar and pause work.
- [ ] All three notes views work in every scene, and the chosen view is remembered.
- [ ] The Notes view shows the mentor's real lines (or a labelled Extra summary).
- [ ] Code view: the highlighted line follows the beats.
- [ ] Reduced motion: nothing moves on its own, and the beat buttons step through.
- [ ] Rotation pauses when the tab is hidden or the hero is off-screen.
- [ ] axe: 0 errors. No layout shift when scenes change (the card keeps its height; the tallest
      scene sets it).
- [ ] Everything below the hero is exactly as in Phase 91.
