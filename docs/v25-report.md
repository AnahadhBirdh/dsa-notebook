# UI v2.5 report (Part 27, Phases 104–108)

The whole lesson now fits on one laptop screen. The scene sits in the middle, with Code and
Variables on the right. Questions pop up over the scene, and the mentor's notes are in a notebook
tab.

## Checks (all on the final code)

| Check | Result |
|---|---|
| `check:one-screen` (every step at 1440×900, 1366×768, 1280×720) | 597 runs, 0 failures. Smallest scene area: 494 / 408 / 360 px |
| `check:scene-fit` (every beat of every step) | 199 steps, 1,964 beats, 0 problems |
| `check:v24` (updated for v2.5, no table view) | 199 steps, all ✓ |
| `check:overflow` | 0 failures |
| `check:layout` | 4,227 frames, 0 failures |
| Browser tests (`npm run test:e2e`) | 180 passed |
| Unit tests, scene goldens | 2,071 passed, 0 golden differences |
| `check:lessons` | 9 / 9 |

Details: [v25-checks.md](v25-checks.md).

## What changed

- **One screen.** The page has four columns: rail | stage | side column | notebook tab. On laptops
  the page never scrolls; cards scroll inside themselves.
- **The bubble bar is one row.** It holds Play, ‹ beat n / m › and a speed menu (with Step by step,
  Restart and the keys). Below the scene are one-line counter tiles, then Back, the progress dots and
  Next.
- **Code and Variables are always on the right.** This fixes the reported missing code on Class 6
  sum4 and pSum. That code was not missing: it sat 1,000+ px down the page, under a tall trace scene.
- **Question pop-up.** "Guess first" opens over the scene. "Show me the answer" reveals it; after an
  answer, the verdict and the Why points appear, then "Watch it run ▶". The "? Question" chip opens
  it again. Learn checkpoints pop up at their beat.
- **Notebook tab (N).** It holds From the notes, Why, the tips, the complexity chips and the links,
  and slides over the Code column. Steps without code show it open.
- **Scenes fit their box.** Space-tally rows are redrawn as label | cubes | bytes. The KEY matches
  each scene. Trace scenes no longer repeat the scalar variables, the stack no longer repeats the
  sentence, and `**bold**` is rendered.
- **Removed:** the Scene | Table switch and the old step panel. The MAP button no longer covers the
  logo.

## Screenshots

- `design/compare-v2-5/phase106/`: before (live v2.4) and after for the Phase 106 steps.
- `design/compare-v2-5/phase108/`: Class 4 hw1 in four states (question, answered, running, notebook
  open), one step from every class, and a step without code. Each is taken at 1440×900 and 1280×720.
  `vs-design/` puts each hw1 shot next to the matching design picture.

## Where it differs from the spec

- **The poll stays as the step's picture,** not a pop-up. Nothing animated sits behind it to cover.
- **The bottom footer line is hidden on lesson screens at laptop size.** That is the "Content from
  the class notes of our mentor…" line. Showing it would make the page scroll. Every other page
  still shows it.
- **Text cut with … has a hover tooltip.** This covers the intro, the Next title, the formulas in
  the tiles, the KEY lines and the scenario inputs; the tooltip shows the full text.
- **Best/Worst case tabs and the "N = 10 / N = 5" tabs sit in the title row,** so they don't take
  rows from the scene. The inputs they run with are also in the Variables card.
- **The nested-rows KEY says "one round of the inner loop", not "the while".** Some of these loops
  are `for` loops.
- **Under 1000 px the page scrolls.** The side column moves under the stage there, as the spec
  allows.
