# UI v2.4 check (Phase 99)

Run on the state after Phase 98 (commit `d225d07`), 1440 × 900 and 375 × 812.

| Check | Result |
|---|---|
| `check:overflow` (every step, practice question and the home page; 3 sizes; before and after answering) | **0 failures** in 981 page views |
| `check:layout` (every frame of every animated diagram and scene; 1440, 1024, 375) | **0 failures** in 6,687 frames |
| axe (lesson screen, home, theory, practice, playground; light and Night) | **0** colour-contrast / serious / critical (after one fix in Phase 100: the result card's small line was 11px at 85% opacity, now 12px at full colour) |
| content check (intro ≤ 120, answer / extra ≤ 220) | all 9 lessons pass |
| golden tests | scene golden 15 scenes / 90 beats / 0 differences, plus 4 home scenes and 7 nested-rows cases; complexity, code-run, codeSync and narration goldens unchanged and passing |

## Screenshots

`design/compare-v2-4/phase99/`: for Class 4 hw1–hw4, Class 3 cmp-4 and Class 6 tle-try, at 1440
and 375 (`<step>-<width>-before.png` and `-after.png`, after a guess and a few beats).
`side-hw1-a.png` / `side-hw1-b.png` put Class 4 hw1 next to `design/screenshots-v2-4/`.

## Differences from the design (at this point)

- Class 4 hw1 matches the design closely: bubble bar, nested-rows floor at the same beat (34 / 55),
  tiles with the formulas after the guess, the step panel order.
- The stage title said "Homework" (the section title); the design shows the step's short title and
  the tag in the eyebrow. Fixed in Phase 100.
- Class 3 cmp-4 and Class 6 tle-try still used the older stage (bubble beside the picture). Phase
  100 puts every step in the v2.4 card.
- The step panel's Why list scrolls inside the panel at 1440 × 900 (the design shows it cut off
  the same way under the fixed footer).
