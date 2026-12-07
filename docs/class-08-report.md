# Class 8 report (Part 31, Phases 117–118)

Class 8 "Loops 1 — Digit Tricks" (`src/lessons/class-08.json`, from the Part 31 kit): 15 steps in
4 sections plus the agenda. Screenshots at 1280 × 720 in `design/compare-v2-5/phase118/`.

## Changes to the lesson file (agreed with the developer)
- **cd-code complexity:** O(log₁₀N) time and O(1) space were marked as from the notes, but had no
  page and the step's notes lines don't state them. They are now marked Extra and shown with the
  Extra label. Nothing else in the file was changed.
- **`practice.problems`:** 5 real GFG / LeetCode problems, each classwork or homework. This list is
  now part of the lesson format (schema, types and docs). The links show at the end of the lesson
  with a CW (blue) or HW (purple) badge, the platform and the difficulty.

## Other changes
- **Complexity answers with a log base:** the checker now reads O(log₁₀N) as O(log N). In Big-O the
  log's base doesn't matter.
- **sumTillSingle (class-08 step 14):** the analyzer answers "Can't determine" for its time. Its
  outer loop sets N to its own digit sum, which no loop pattern the analyzer knows covers. This is
  the honest answer, and it is allowed for this step only. Its space must still be exact (it is:
  O(1)), and the golden suite still has 0 wrong verdicts.
- **Complexity card fix (Playground):** counts that grow by a fixed step each time N grows ×10
  (count digits: 2, 3, 4) were called "constant: O(1)". They are now called log N, and the N = 10⁵
  estimate adds those steps instead of multiplying (6 iterations, not 7).
- **Practice test:** the Class filter's number of options is now counted from the lesson files, so
  adding a class doesn't break it.

## Step-by-step checks (all 15 steps, 1440 × 900)

| check | result |
|---|---|
| every step has a scene (none empty, no placeholder), no page scroll, no page errors | ✓ 15 / 15 |
| Guess first on prim-quiz, cd-dryrun, rev-dryrun, std-examples | ✓ steps 5, 7, 11, 15 |
| cd-dryrun asks "How many iterations does count(6432) take?" with 3 / 4 / 5 / 6 | ✓ |
| cd-dryrun table: N = 6432 → 643 → 64 → 6 → 0, c = 1 → 2 → 3 → 4 | ✓ 4 rows |
| rev-dryrun table: d = 2, 3, 4, 6; r = 2 → 23 → 234 → 2346 | ✓ 4 rows |
| cd-code: count(6432) returns 4; count(0) returns 1 | ✓ |
| rev-code: reverse(6432) returns 2346 (reverse(0) = 0) | ✓ |
| std-code: sumTillSingle(198) returns 9 (99993 → 3) | ✓ |
| cd-code complexity (Try it → Playground): O(log N) time, O(1) space, same answers as the notes' code on 64 tests | ✓ (O(log₁₀N) = O(log N)) |
| problem tests: 13 cases (count, reverse, sumTillSingle), run in the interpreter and in real g++ | ✓ 13 / 13 both |

## Checks

| check | result |
|---|---|
| lint, build | clean |
| `check:lessons` | 10 files, 0 failed (Class 8: 5 sections, 15 steps) |
| unit tests | 2,137 passed; scene golden 0 differences; complexity golden 128 exact, 1 unknown (sumTillSingle), 0 wrong |
| e2e | 205 passed, plus the 2 practice tests, which pass after the class-count fix (6 / 6) |
| `check:one-screen` | 642 step × size runs + 20 page runs, 0 failures |
| `check:scene-fit` | 214 steps, 2,084 beats, 0 problems (no empty scene) |
| `check:overflow` | 1,155 page views, 0 failures |
| `check:layout` | 4,584 frames, 0 failures |
| `check:v24` | 10 passed |

## Screenshots (`design/compare-v2-5/phase118/`, 1280 × 720)
- `prim-extract-3-rows.png`: the trace table with all 3 rows (198, 6432, 435)
- `cd-dryrun-predict.png`: the Guess first card
- `cd-code-trace-6432.png`: the code-run trace for N = 6432, at beat 9 (N = 64, c = 2)
- `rev-dryrun-4-rows.png`: the trace table with all 4 rows, return r = 2346

## Not part of this phase
- `src/data/practice-registry.json` and the copy in `lessons/` came with the kit for Part 32. They
  aren't used yet and aren't committed.
