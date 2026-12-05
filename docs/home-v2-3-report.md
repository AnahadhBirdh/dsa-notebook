# Home showcase (Part 24, Phases 92–94): report

## Where each scene's notes come from

The Notes view shows the mentor's lines **word for word** from these lesson steps. The lines are
picked by position in `src/home/showcase.json` (`notesLines`), never retyped. `src/lib/showcase.test.ts`
checks that every shown line is in that step's `notes`.

| Scene | Notes from | Lines shown | "Open lesson →" goes to | Code view |
|---|---|---|---|---|
| 1. 1-second tray | Class 6 `tle-assume` | "Online server power = 10⁹ instructions/sec", "Online server power = 10⁸ iterations/sec", "#Online Time limit: 1 sec", "→ Code Iteration limit = 10⁸ iterations" | Class 6 `tle-try` (has no notes of its own) | the four algorithms' iterations at the chosen N, worked out (Extra) |
| 2. Loop | Class 3 `it-1` (was `null`) | "# Calculating Iterations:", "for(int i=1; i<=100; i++)", "# i = [1 100]: b − a + 1 = 100 − 1 + 1 = 100" | `it-1` | `for(int i=1; i<=8; i++)` example, labelled Extra (the mentor's code counts to 100, the animation to 8) |
| 3. Halving | Class 3 `it-6` | "# N is the integer", "Q6: int i = N; while(i > 1){ i = i/2; }", "# obs2: After x iterations i = N/2^x", "# obs1: When code stops, i = 1." | `it-6` | the mentor's code from `it-6` |
| 4. Nested loops | Class 4 `n3` (was `null`) | "i = 1: j = [1..N]  # N times", "# Outer loop: N", "# Inner loop: N²", "# Total: N + N²" | `n3` | the mentor's code from `n3` |
| 5. Call stack | Class 6.5 `fn-call` (was `null`) | "2. You can call a function using its name from inside another function", "3. When function returns, function call becomes that return value." | `fn-call` | the mentor's code from `fn-call` (lines 3–13: `fact` and the first call in `main`) |

No scene needed `fallbackNotes`.

## Checks (Phase 94)

- **axe:** 0 problems of any impact, in all 5 scenes × 3 views, in both the light and Night themes
  (`tests/e2e/showcase-a11y.spec.ts`). The existing a11y suite also passes.
- **Keyboard:** Tab reaches the selected tab, ←/→ go through all five scenes (focus follows), the
  next Tab is the pause button, Space pauses (the beat freezes) and plays again, then come the view
  switch → notes panel → "Open lesson →".
- **Below the hero:** the HTML of everything under the hero is identical to Phase 91 at 1440px and
  375px. Phase 91 was built from commit `9866e6c` and compared with this build. The pixel diff
  shows only a sub-pixel vertical shift of the same content: the hero's height changed by a
  fraction of a pixel. The CSS for those sections has not changed.

## Screenshots

`design/compare-v2-3/side-<scene>-<view>.png`: the design picture (left) next to this build
(right), at the same beat, 1440px wide. The raw shots are in `design/compare-v2-3/ours/`, plus
`phone-375-loop-notes.png` and `phone-375-tray-notes.png` (at 375px the notes sit under the animation).

## What does not match the design, and why

1. **The notes text is different.** The design's lines (e.g. "# Iterations of a loop",
   "# Functions") are made up. The page shows the mentor's real lines from the steps above, as the
   content rule says. Some real lines are long, so they wrap onto two ruled lines (e.g. Class 3
   `it-6` Q6, Class 6.5 `fn-call`).
2. **The call stack uses the mentor's own example.** The design uses `square(5)` / `area(5)`
   (made up). Class 6.5 has its own example (`fact(4)` called from `main`), so the scene shows
   main → fact(4) with n = 4 → f = 1 → f = 24 → returns 24 → box removed, a = 24 → prints 24. The
   depth therefore goes up to 2, not 3.
3. **Nested loops say "inner loop".** The counter reads "INNER LOOP" and the last sentence says the
   inner loop ran 16 = N² times, because the mentor's `n3` gives Inner loop: N², Total: N + N².
4. **The code is the mentor's** for halving, nested loops and call stack, so line numbers and
   wording differ from the design (`void fun(int N){ … print("Hello2"); … }`). The loop scene keeps
   the design's example code, marked "Example · Extra, not from the class notes".
5. **The tray's Code view** shows each algorithm's iteration count at the chosen N (marked Extra).
   The design shows an O(N²) loop, which did not match the O(N) on screen.
6. **The tray sentence** prints "about 10⁵ iterations" (the shared number formatter), where the
   design shows "100,000". Because of that the line breaks differently.
7. **The N switch** reads "N = 10³ 10⁵ 10⁶" (one "N =" label). Our card is about 756px wide, not
   the design's 820px, and with "N =" on every button the two switches did not fit on one line.
8. **Reduced-motion screenshots:** these were taken with reduced motion on, so you can see the
   "‹ beat ›" buttons next to the play button. Without reduced motion only the pause/play button
   shows, as in the design.
9. **Fonts:** the design pictures use a fallback font. The page uses Caveat for the notes, as the
   spec says.
