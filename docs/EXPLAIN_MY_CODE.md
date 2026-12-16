# Explain my code (spec)

A student pastes or writes their own code, and the app explains it **the way the lessons do**:
an animation with the Guide narration, the Variables panel and the moving code highlight, plus a
map of what each part does, its time and space complexity, warnings about real bugs, and links to
the lesson steps that teach each pattern it found.

The rule that makes it trustworthy: **every number and every frame comes from actually running the
code** in our interpreter (docs/PLAYGROUND.md) and from the analyzer (docs/COMPLEXITY.md). The AI
(Notebook AI) only writes an optional plain-words summary, clearly labelled, and is never the source
of a number.

It is the student's own experiment, not the mentor's notes: always labelled
**"Explain my code: your code, explained by the app (not from the notes)"**, in the guide style.

## Where it appears

- Playground: a button **"✨ Explain my code"** next to Run.
- Practice: after any verdict on a code question, **"Explain my code"**.
- Standalone page `#/explain`: a code box, inputs, and an **Examples** menu (the 14 programs in
  `tests/explain-fixtures.json`, named in plain words: "Triangle nested loop", "Halving loop",
  "Count factors in √N", "Search an array", "Recursive sum", "A loop that never ends", …).
- Shareable: "Share" puts the code (and inputs) in the URL hash, compressed (lz-string), e.g.
  `#/explain?c=…`. Opening the link explains the same code. History: the last 10 explained programs
  in localStorage (`dsa-notebook:explain:v1`, try/catch), with "Clear history".

## Inputs

Parameters get input boxes like the playground. Defaults are chosen **small, so the animation is
short and readable**: integers N = 6 (M = 4, others 3); arrays 6 random values in 1…9; a key `k`
gets a value that is in the array. A tip under the inputs: "Small inputs make a clearer animation.
The complexity is worked out for all N." The student can change everything. If an array is shorter
than N, show the playground's warning.

## What the explanation page shows (top to bottom on phones; animation left, map right on desktop)

1. **Summary line** (computed, always shown): one sentence built from the code map, e.g.
   "`countFactors` has 1 loop that runs about √N times, checks `N % i == 0`, and returns a count.
   Time **O(√N)**, extra space **O(1)**."
2. **Code map**: the code with coloured brackets beside each part and a card per part, from the
   syntax tree:
   - setup ("Line 2: creates `c = 0`"), each loop ("Lines 3-8: loop, `i` from 1 while `i*i <= N`,
     +1 each round"), nested loops shown inside their parent card, `if` blocks ("Line 4: only when
     `N % i == 0`"), `return`/`print`, recursive calls ("Line 3: calls itself with `N-1`").
   - Tapping a card jumps the animation to the first frame of that part (chapters, below).
3. **The animation** (the main part), with chapters:
   - Chapters follow the code map: "Setup", "Loop on i", "Return", one per top-level part. A chapter
     bar above the controls shows them; ⏮ / ⏭ chapter buttons, plus the normal controls, Step by
     step, speeds.
   - Frames are the interpreter's trace events, with the playground's narration templates, the
     Variables panel and the code highlight, in the same layout as lessons (code beside the
     animation, docs/LESSON_FORMAT.md sync rule: highlight, Variables and narration always show the
     same event).
   - **The picture is chosen automatically** (see "Choosing the picture"). Long loops compress like
     `loop-run` (first 3 rounds, a "… k more rounds …" frame, last 2).
   - Run-time problems appear as the last frame with a red stamp and plain words (infinite loop,
     out of range, overflow, recursion too deep).
4. **Complexity card**: the analyzer's verdict for time and space with its reasoning lines, the
   bytes formula like the notes, and the TLE line using Class 6's rule ("N = 10⁹ → about 10 sec →
   TLE on a 1-second judge"). If the code came from a lesson or practice question that has a target,
   show the comparison card too.
5. **Patterns found → "Learn this"**: one card per detected pattern (table below), each with a plain
   explanation and a link to the lesson step(s), opening in the same side drawer as Practice.
6. **Things to check** (only when certain, never guesses): from the pattern table's warnings and
   from the run itself (overflow happened, index out of range happened, infinite loop detected,
   a variable read before it was set).
7. **Practise this**: up to 3 practice questions whose `skills` match the patterns found.
8. **In plain words (AI, optional)**: "Ask Notebook AI to explain in plain words". Sends the code,
   the code map, the patterns, the complexity verdict and any warnings to `/api/ask` with mode
   `explain`. System prompt additions: "Explain this student's code in 3-6 short sentences for a
   beginner, in the order the code runs. Use only the facts given (complexity, counts, warnings); do
   not state any other numbers. If the code has a bug listed in warnings, explain it kindly." Shown
   in a box labelled "AI explanation: can make mistakes". Fallback when unavailable: nothing (the
   computed sections already explain).

## Choosing the picture (deterministic rules)

Pick per top-level part, in this order; the first match wins. The chosen picture is named in a
small chip ("Picture: iteration table") so students learn the names.

| Code shape (from the syntax tree + trace) | Picture | Like the lesson diagram |
|---|---|---|
| a shrinking range over an array (`lo`/`hi`/`mid`, binary search) | **range on array cells**: lo, mid, hi pointers above the cells, the live range shaded, the discarded half greyed out each round | (new) |
| a recursive function | **call stack**: frames pushed/popped, each with its arguments and local values; the return value travels down | (new) |
| nested loops | **iteration table**: one row per outer value, the inner values and count, Outer / Inner / Total counters | `code-run` view `iterations` |
| a loop that indexes an array with its loop variable | **array cells** with the index pointer, read/write outline | v2-arrays Variables view |
| a loop whose variable is multiplied or divided (`*2`, `/2`, `*k`, `/k`) | **value bar**: the bar doubles/halves, with N marked | `loop-run` `*2` / `/2` |
| any other loop | **value track**: the values the loop variable takes, current one ringed, iteration counter | `loop-run` |
| no loops, no recursion | **step list**: one frame per statement | `code-run` view `trace` |

The Variables panel and code highlight are always present, whatever the picture.

## Patterns (detected from the syntax tree; each one is tested)

| id | Detected when | "Learn this" link | Warning |
|---|---|---|---|
| `counted-1-to-N` | `for(i=1; i<=N; i++)` where the bound is a parameter (reported once even if several loops match) | Class 3 › it-3 | |
| `counted-0-to-N` | `for(i=0; i<N; i++)` | Class 3 › it-4 | |
| `constant-bound` | loop bound is a number, not depending on input (not reported for a loop already matched by `inner-not-reset`) | Class 6 › sum4, loop-1e5 | |
| `halving` | `i = i/2` (or `/= k`) towards a constant | Class 3 › it-6, it-7 | |
| `doubling` | `i = i*2` (or `*= k`) towards a bound, start ≥ 1 | Class 3 › it-9, it-10 | |
| `sqrt-bound` | condition `i*i <= N` (or `i <= sqrt(N)`) | Class 1 › opt-3, opt-8 | |
| `divisibility-check` | `N % i == 0` | Class 1 › cf-1 | |
| `factor-pairs` | uses `N/i` as a partner inside a `%` check, with an `i == N/i` case | Class 1 › opt-1, opt-7 | if the `i == N/i` case is missing: "Perfect squares get counted twice (Class 1, N = 16)" |
| `nested-square` | inner bound = outer bound = N | Class 4 › n3 | |
| `nested-triangle` | inner bound is the outer variable (`j <= i`) | Class 4 › n5 (Class 3 › sum-2) | |
| `nested-down-to-i` | inner loop counts down to the outer variable | Class 4 › n6 | |
| `inner-not-reset` | inner loop variable declared outside the outer loop | Class 4 › n7 (Class 3 › nest-5) | |
| `nested-halving-outer` | outer halves, inner runs up to it | Class 4 › n8, n8-sum | |
| `array-index-scan` | loop reads `ar[i]` with the loop variable | Class 5 › search | |
| `early-return-search` | `return` inside the loop when an element matches | Class 5 › search | "Best case 1 round, worst case N: Big O takes the worst case." |
| `running-max` | `if(ar[i] > max) max = ar[i]` | Class 6 › sc-maxarr | |
| `recursion-linear` | one recursive call with `N-1` | Recursion lessons when they exist; until then no link, just the explanation | |
| `infinite-multiply-zero` | multiplicative update with start 0 (or `i = i*i` from 1) | Class 3 › it-8, Class 3.5 › q5 | "This loop never ends: i stays the same." |
| `caret-is-xor` | `^` used where a power looks intended (`2^N`, `10^5`, `x^2`) | Class 4 › hw2, Class 6 › loop-1e5 | "`^` is XOR in C++, not power, and `<=` is checked before `^`: `i<=2^N` means `(i<=2)^N`. Use `pow(2, N)` or `1<<N`." |
| `binary-search` | shrinking range `lo`/`hi` with `mid` (loop or recursion) | none yet (Searching classes later): explanation only, "the range halves each round → about log₂N rounds" | "Needs a sorted array." when the input is not sorted |
| `two-pointers-converge` | `i` from the start and `j` from the end move towards each other | none yet: explanation only | |
| `int-overflow` | the run produced an int overflow warning | Class 6 › con-q, con-code | "The value went past int's limit (≈ 2×10⁹) and wrapped around. Use long / long long." |

Lesson links point to real step ids; a unit test fails if any link is broken. New lessons add
patterns here (e.g. prefix sums, two pointers) as the course grows.

## Programs with `main` (fix)

Students usually paste a whole program. Then:
- The page explains the **focus function** chosen by the analyzer rules (docs/COMPLEXITY.md,
  "Which code is analysed"), e.g. `binarySearch`, and says so at the top: "`main` sets up example
  data and calls `binarySearch`; here is how `binarySearch` works."
- The **Run with** dropdown defaults to "the program (main)" when main exists, so the example data
  from the student's own main is used. The trace **steps into every call** (call stack shown), and
  chapters are per function: "main: setup", "binarySearch: loop", "binarySearch: return",
  "main: print".
- The summary line and the complexity card are about the focus function, with N named
  ("N = n, the number of elements").
- Golden v2 case `bs-iter-main` is the student's exact program: its explanation must show the range
  picture with 2 rounds (mid = 3 → 40 < 60 → lo = 4; mid = 5 → found), return 5, print 5, and the
  card O(log N) time, O(1) auxiliary (low, high, mid = 12 B).

## Limits and honesty

- Code the interpreter can't run yet (strings, stacks, …): show the code map and patterns that can
  be found from the syntax tree, and say "I can't animate this yet: strings come in a later version
  of the playground." Never fake an animation. (STL containers run since v4: their pictures,
  patterns and warnings are in docs/STL_V4.md "Pictures".)
- Very long runs: the animation records at most 2,000 trace events (playground rule); after that,
  show "The animation shows the first 2,000 steps. Counts and complexity cover the whole run."
- The analyzer's "Can't determine" is shown as is.
- No code leaves the browser unless the student presses the AI button (privacy note under it, as in
  AI_ASSISTANT.md).

## Tests

`tests/explain-fixtures.json`: 14 programs with inputs and expected results. The loop counts were
measured by compiling an instrumented copy with g++, not written by hand. For each fixture the test
checks:
- the detected patterns equal `patterns` (exactly, no extras);
- the chosen picture equals `visual`;
- each loop's body ran `loopRuns[line]` times in the trace; the return value equals `returns`; the
  number of printed lines equals `printedLines` (and `printed` when given); `maxStackDepth` for
  recursion;
- the analyzer's time equals `time` (`INFINITE` = the run is stopped as an infinite loop and the
  animation ends with the ∞ stamp);
- every frame has narration, and the sync rule holds (highlight, Variables, narration).
Also: an e2e test pastes `ex-triangle` into `#/explain`, plays it, opens a "Learn this" link and
comes back; a share link round-trips the code exactly.
