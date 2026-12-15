# Home page v3

Approved by Anahadh on 15 Dec 2026 (design canvas "DSA Notebook: new home page"). It replaces the
v2.2/v2.3 home (hero with the live tray showcase, four numbers, resume card, four "how" cards, the
metro-line journey, two feature cards). The old page was crowded and it was unclear what to click.

## Parts, top to bottom

1. **Hero**
   - Pill: "Satya Sir's DSA class · N classes ready". N is counted from `src/lessons`.
   - Headline "Your DSA class, one clear step at a time." ("at a time." in green highlighter), plus one sentence.
   - First visit: one dark button, **Start with Class 0**, and "See all classes ↓".
   - With progress: the **Continue** card instead: the class, its chapter and step, the step's title, and a progress bar.
   - Right side: **the 3D lesson pages** (`src/components/home/HeroPages.tsx`).
2. **Every step works the same way**: Read · Watch it run · Try it.
3. **The course**
   - The first group of the Class 0 roadmap (`findRoadmap`, notes page 5) as topic buttons (`aria-pressed`).
   - A topic with no classes yet is disabled (grey, dashed).
   - The picked topic's classes are cards. Each card shows the class number, title, a Done / In progress / Start here badge, a progress bar, chapters and steps, and Start / Continue / Review. A card opens the Class page.
   - The roadmap's later groups appear as one line ("After DSA 1 comes DSA 2: …").
4. **When you want more**: Practice (the count of questions), Playground, and Ask Satya Sir.
   - The Ask card opens the assistant panel through `openAsk`.
   - It says the helper is not your mentor and can make mistakes.
5. Invalid lesson files are listed with their errors, as before.

## The 3D lesson pages

Three cards tilted in CSS 3D (`perspective`, `preserve-3d`), floating slowly:

- **Notes**: the mentor's own lines, never retyped. They are read from `class-01.json`: step `cf-1` lines 1–2 and step `cf-2` line 1. They carry the source "Class 1 · page 4" and use the Caveat note font.
- **Code**: lines of step `cf-4`'s code. The lit line follows the loop: the `if` line when i is not a factor, `c++;` when it is.
- **Run**: the cells 1…12 and "… 24". N comes from `cf-2`'s factor-scan diagram. Each frame is computed with `n % i` in `src/lib/heroFrames.ts`, which is unit-tested against the notes: 8 factors of 24.

With reduced motion, nothing moves and the picture shows the last frame (c = 8). If the steps are missing, nothing is drawn.

## Styles

`src/styles/home-v3.css` uses tokens only, so the Night theme works. Under 900 px wide, the grids become one column. Under 760 px, the 3D pages shrink and the page never scrolls sideways (tested).

Removed with the old hero tray, since nothing uses them any more: `src/components/home/Showcase.tsx`, `HomeTray.tsx` and `ShowcaseStage.tsx`; `src/lib/showcase.ts` and its test; `src/home/beats.ts` and `src/home/tray.ts`; the e2e tests `showcase.spec.ts` and `showcase-a11y.spec.ts`. `src/home/showcase.json` stays: `tests/scene-golden.test.ts` still checks its scenes.
