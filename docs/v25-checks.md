# UI v2.5 checks (`npm run check:one-screen`, `npm run check:scene-fit`)

docs/UI_V2_5.md section 6. Written by tests/v25/summary.ts.

<!-- one-screen -->
## check:one-screen

Every step at 1280×720, 1366×768, 1440×900: no page scroll; the scene area ≥ 440px (1440×900), ≥ 380px (1366×768), ≥ 360px (1280×720); Code and Variables on screen (steps with code); Back and Next on screen. Measured with the question pop-up open and after it closes.

**597 step × size runs, 0 with a ✗.** Smallest scene area: 1280×720 360px · 1366×768 408px · 1440×900 494px.
<!-- /one-screen -->

<!-- scene-fit -->
## check:scene-fit

On every beat of every step (1440 × 900): every drawn element inside the scene area and off the KEY strip.

**199 steps, 1964 beats, 0 steps with a problem.**
<!-- /scene-fit -->
