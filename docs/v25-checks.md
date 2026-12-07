# UI v2.5 checks (`npm run check:one-screen`, `npm run check:scene-fit`)

docs/UI_V2_5.md section 6. Written by tests/v25/summary.ts.

<!-- one-screen -->
## check:one-screen

Every step at 1280×720, 1366×768, 1440×900: no page scroll; the scene area ≥ 440px (1440×900), ≥ 380px (1366×768), ≥ 360px (1280×720); Code and Variables on screen (steps with code); Back and Next on screen. Measured with the question pop-up open and after it closes.

**597 step × size runs, 0 with a ✗.** Smallest scene area: 1280×720 363px · 1366×768 411px · 1440×900 497px.
<!-- /one-screen -->

<!-- one-screen-pages -->
## check:one-screen: the other pages

Playground (empty and after Run), practice (a code question, a choice question), every theory page and My Notes (docs/PAGES_V2_5.md section 6): no page scroll.

**20 page × size runs, 0 with a ✗.**

| page | size | page scroll |
|---|---|---|
| playground | 1440×900 | ✓ |
| playground after Run | 1440×900 | ✓ |
| practice code question | 1440×900 | ✓ |
| practice choice question | 1440×900 | ✓ |
| theory constant-time | 1440×900 | ✓ |
| theory constraints | 1440×900 | ✓ |
| theory instructions-and-tle | 1440×900 | ✓ |
| theory iteration | 1440×900 | ✓ |
| theory space-complexity | 1440×900 | ✓ |
| my notes | 1440×900 | ✓ |
| playground | 1280×720 | ✓ |
| playground after Run | 1280×720 | ✓ |
| practice code question | 1280×720 | ✓ |
| practice choice question | 1280×720 | ✓ |
| theory constant-time | 1280×720 | ✓ |
| theory constraints | 1280×720 | ✓ |
| theory instructions-and-tle | 1280×720 | ✓ |
| theory iteration | 1280×720 | ✓ |
| theory space-complexity | 1280×720 | ✓ |
| my notes | 1280×720 | ✓ |
<!-- /one-screen-pages -->

<!-- scene-fit -->
## check:scene-fit

On every beat of every step (1440 × 900): every drawn element inside the scene area and off the KEY strip.

**199 steps, 1964 beats, 0 steps with a problem.**
<!-- /scene-fit -->
