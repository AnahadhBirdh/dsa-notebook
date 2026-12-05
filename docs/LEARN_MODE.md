# Learn mode: concept scenes, dialog bubbles, checkpoints and theory pages (spec)

## Why

The lessons follow the notes step by step. That works for revision, but a beginner who has never
seen the idea needs three more things:
1. **See it happen**: an animation of what really goes on (the CPU ticking, memory filling up), not
   only the notes' lines appearing one by one.
2. **Be talked through it**: words next to the thing that is changing, a dialog bubble that moves.
3. **Read it properly**: a full theory page per concept (what, why, how it works inside, worked
   examples, mistakes, exam questions), built on the mentor's notes, like a good textbook article.

Nothing in the notes view is removed. Learn mode adds a layer on top.

## Files

| File | What |
|---|---|
| `src/learn/<lessonId>.json` | The learn layer for one lesson: for each step id, its concepts and its scene. The lesson file itself is not changed |
| `src/concepts/<conceptId>.md` | One theory page per concept, shared by every lesson that uses the concept |
| `src/scenes/<kind>/` | One React component per scene kind (5 now), plus its state machine in plain TypeScript |
| `tests/scene-golden.json` | For every scene beat in the pilot: the exact state after that beat (computed by our reference script). The scene state machines must reproduce it |

`src/learn/<lessonId>.json`:
```json
{
  "schemaVersion": 1,
  "lesson": "class-06",
  "steps": {
    "tle-assume": { "concepts": ["instructions-and-tle"], "scene": { … } }
  }
}
```
- `concepts`: concept ids (files in `src/concepts/`). The step shows "Read the theory: {title}" for
  each.
- `scene?`: the concept animation (below). A step may have concepts without a scene.

## How it looks

### Modes
A switch in the header: **Learn** (default for new visitors) and **Revise** (remembered in
localStorage `dsa-notebook:mode:v1`).
- **Learn**: a step with a scene opens on **See it**; checkpoints are on; the "Read the theory"
  card sits right under the step title.
- **Revise**: steps open on **Notes view** (today's diagram); checkpoints are off (the bubble just
  shows the answer); theory links are a small chip at the bottom.
- Notes only mode (existing) still hides all added content, scenes and bubbles included.

### The diagram area
A segmented control above the picture: **See it** · **Notes view**. Only shown when the step has a
scene. The code panel stays beside the picture in both (layout rule from Part 10 unchanged). Both
views share one control bar (⏮ ◀ ▶ ▶| counter, speed, Step by step).

### Read the theory
- Card under the step title: "📖 Read the theory: Instructions and TLE (8 min)". Reading time =
  words / 200, rounded up.
- Opens `#/concept/<id>` as a full page: the theory, with "← Back to Class 6, step 6" when opened
  from a step. Scroll position is restored on back.
- `#/concepts`: an index of all concept pages, grouped by class, with search (titles and headings).
- Each concept page lists "Used in" (every step whose learn layer names it) at the bottom.

## The dialog bubble (all animated diagrams, not only scenes)

One shared component, `<Bubble>`, replaces the narration box under the picture.

**Rule: the bubble never overlaps the picture.** Not the anchor, not the element that is moving,
not any part of the diagram. (Floating it over the picture and "looking for free space" was tried
in the prototype and covered the timer bar while it was animating.) Instead:
- **Its own lane.** On screens ≥ 900px wide the diagram area is split: picture on the left, a
  **bubble lane** (240px) on the right. Below 900px the lane is a strip directly under the picture.
  The code panel stays beside the diagram area as before (Part 10 layout rule); at widths where the
  lane plus code would not fit, the lane moves under the picture.
- **Pointer line.** A thin dashed purple line (SVG, drawn over the gap between lane and picture,
  `pointer-events: none`) runs from the bubble's edge to the anchor, ending in a small dot on the
  anchor's nearest edge. In the right-hand lane the bubble slides vertically to line up with its
  anchor (clamped to the lane), so the line stays short. In the bottom strip the line goes up to
  the anchor. The line may cross empty space and borders, never text or the element that changes
  in this frame (route it around the anchor's edge, not through its middle).
- The anchor gets a 1.5px purple outline. When the anchor changes, the bubble slides and the line
  redraws (250 ms; instant with reduced motion).
- Top line: a small speaker label (`who`), e.g. "The CPU", "Loop gate", "Memory", "Verdict". Below:
  the narration (same Markdown subset as today: **bold**, `code`).
- The picture keeps its full size: the lane is extra space, the diagram is never shrunk to make
  room for it below 900px (the strip goes under it instead).
- `aria-live="polite"` on the bubble text (it is the narration region now).
- Frame without anchor: the bubble stays in the lane with no pointer line.
- Checkpoint questions (below) also live in the lane, so options never cover the picture.

### Anchors for the existing diagram types (so every lesson gets bubbles for free)
| Type | Anchor of a frame |
|---|---|
| `code-run`, `loop-run`, `factor-scan` | the variable that changed in the Variables panel; for a check frame, the condition in the code panel; for print, the output panel |
| `derivation` | the line that just appeared |
| `trace-table` | the row that just appeared (footer / fix frames: the footer) |
| `space-tally` | the item's row; totals: the total |
| `growth-chart` | the curve being drawn; probes: the probe dot of the lower curve; crossing: the dot |
| `order-ladder`, `term-share`, `tle-check`, `time-compare`, `env-compare` | the row / bar of that frame |
| `stack` | the top plate |
| `graph-fire` | the node or pipe of the event |
| `factor-columns`, `card-sort`, `grouping`, `power-ladder`, `pair-sum`, `number-line` | the item that changed |
`who` for existing types: the diagram's own label ("Loop i", "Line 4", "Step 2"); scenes set it per
beat.

## Scenes

A scene is a small animated world for one concept. Its **state machine** (plain TypeScript, no
React) takes the scene's params and beats and produces one state per beat; the component only draws
states. All numbers come from the state machine; text uses placeholders, so prose can never
disagree with the picture.

```json
"scene": {
  "kind": "machine",
  "params": { … },
  "beats": [
    { "do": "focus", "at": "cpu", "who": "The CPU", "say": "…" },
    { "do": "buildIteration", "at": "iteration", "who": "One iteration", "say": "… {insPerIter} …" },
    { "do": "pause", "checkpoint": { "q": "…", "options": ["…"], "correct": 0, "why": "…", "replayFrom": 1 } }
  ]
}
```

Beat fields: `do` (an action of that kind, with its arguments in `args`), `at` (anchor id), `who`,
`say` (Markdown + placeholders `{name}` from the state, formatted by the scene number format
below), `checkpoint?`, `ms?` (how long the
beat's own motion lasts, default 1500; the beat waits for its motion before Next is enabled when
Step by step is on).

### Number format for scenes (`formatSceneNumber`, shared)
Exactly this, so the golden file matches character for character:
- booleans → "yes" / "no"; strings as they are
- a non-integer below 10 → up to 3 decimals, trailing zeros removed (0.001, 1.5); other
  non-integers are rounded to an integer first
- integers (BigInt-safe), with "−" (U+2212) for negatives:
  - ≥ 1,000 and an exact power of ten → "10" + superscript exponent (10⁵, 10¹⁴)
  - ≥ 10⁶ and a single digit times a power of ten → "d × 10ⁿ" (2 × 10⁹, 5 × 10⁷)
  - below 10¹⁰ → thousands separators (2,147,483,647; 4,056)
  - otherwise one decimal mantissa: "9.2 × 10¹⁸"

### Checkpoints
A beat with `checkpoint` stops playback and turns the bubble into a question: the options as
buttons. Right → "**Right!** {why}" and playback continues. Wrong → "Not quite. {why}" with two
buttons: "Watch that part again" (jumps to beat `replayFrom` and plays to here) and "Continue".
Answers are remembered per step (localStorage, try/catch). In Revise mode the bubble shows the
answer directly. A checkpoint never blocks the code panel, the theory link or the step list.

### Scene kinds
For each: params, state, anchors, actions. All motion uses the shared animation clock (so speed,
pause and reduced motion work everywhere).

#### 1. `loop-machine`: what an iteration is
A loop drawn as a machine on a number track: the loop variable is a token on the track; a **gate**
checks the condition; the **body** box lights up when the body runs; the **update** arrow moves the
token; a **round counter** counts iterations.
- params: `var`, `start`, `cond` (`<`, `<=`, `>`, `>=`), `bound` (number or `"N"`), `update` (`++`,
  `--`, `*2`, `/2`), `n`, `body` (label shown in the body box, e.g. `s = s + i`), `track`
  (`[from, to]` numbers drawn on the track)
- state: `value`, `rounds`, `phase` (`init` | `check` | `body` | `update` | `done`), `checkResult`,
  `history` (values seen)
- anchors: `track`, `token`, `gate`, `body`, `update`, `counter`
- actions: `init`, `check`, `body`, `update` (one event each), `round` (check → body → update as
  three animated sub-steps inside one beat), `iterate` (to the next iteration's body in one beat:
  update after a body, then check, then the body if the check passes; the first `iterate` starts
  the loop; used by the home showcase's tile view), `runToEnd` (rounds until the gate says no, 300 ms per
  round, compressed after 12 like loop-run), `setN {n}`
- placeholders: `{var}`, `{value}`, `{rounds}`, `{bound}`, `{n}`, `{check}` (e.g. `3 <= 5`),
  `{checkResult}` (yes / no)

#### 2. `race`: constant vs growing
Two (or three) lanes, each a loop doing its iterations as dots filling a lane; the lane's counter
and a bar on a shared log scale. An N dial above.
- params: `lanes: { label, expr }[]` (math expressions, `src/lib/mathExpr.ts`), `ns: number[]`
- state: `n`, per lane `count`
- anchors: `dial`, `lane:0`, `lane:1`, `lane:2`
- actions: `setN {n}` (counters animate to their new counts), `run` (lanes fill at the same speed:
  1 dot = 1 iteration up to 40 dots, then the bar takes over)
- placeholders: `{n}`, `{count:0}`, `{count:1}`, `{label:0}`, `{label:1}`, `{ratio}` (count:1 ÷
  count:0, rounded)

#### 3. `machine`: instructions, the clock and TLE
The CPU with a clock counter; a strip of instruction chips that make up one iteration; an iteration
counter; a timer bar with a dashed **1 s** line; a verdict stamp.
- params: `hz` (default 1e9), `insPerIter` (default 10), `instructions: string[]` (chips; length =
  insPerIter unless `countOnly`), `limitSec` (default 1), `code?` (a label like "countfactor")
- state: `ticks`, `iters`, `seconds`, `chipsLit`, `verdict` ("works" | "might fail or pass" | "TLE" | null),
  `run?` `{ label, n, expr, iterations, seconds }`
- anchors: `cpu`, `iteration`, `counter`, `timer`, `verdict`, `controls`
- actions: `buildIteration` (chips light one by one, ticks +1 each), `runFor {seconds}` (clock runs:
  ticks = seconds × hz, iters = ticks ÷ insPerIter), `setInsPerIter {k}` (chip strip grows/shrinks),
  `runCode {label, expr, n}` (iterations = expr(n); seconds = iterations × insPerIter ÷ hz; timer
  animates up to min(seconds, 1.5 × limit), the bar turns red past the line), `verdict` (from the run's
  seconds: < 0.5 × limit → "works"; 0.5 × limit … limit → "might fail or pass"; > limit → "TLE".
  With 10 instructions per iteration that is: < 5×10⁷ iterations works, 5×10⁷ … 10⁸ might fail or
  pass, > 10⁸ TLE, which matches the notes, Class 6 page 3. `tle-check` switches to this same rule
  so the two never disagree), `tryIt {ns, exprs}` (shows N and complexity pickers
  and a Run button; each run is computed the same way)
- placeholders: `{ticks}`, `{iters}`, `{seconds}`, `{insPerIter}`, `{perSecond}` (hz ÷ insPerIter),
  `{iterations}`, `{verdict}`, `{n}`, `{label}`

#### 4. `range-meter`: constraints decide the data type
An array sketch (N boxes, drawn as "…" past 12), a **sum gauge** on a log number line, and two
containers: an **int box** (−2,147,483,648 … 2,147,483,647) and a **long box** (±9.2×10¹⁸). Plus an
**odometer** that shows int wrap-around digit by digit.
- params: `n: [min, max]`, `value: [min, max]` (element range), `values?: number[]` (a concrete
  array for the odometer)
- state: `arrayLen`, `fill`, `sum` (BigInt), `min`, `max`, `type` ("int" | "long" = long long),
  `fits`, `odometer` (int32 value), `trueSum` (BigInt), `added` (how many `values` were added)
- anchors: `array`, `sum`, `int`, `long`, `odometer`
- actions: `smallest` (min sum: the shortest array with the smallest value, or the longest array
  when the smallest value is negative), `largest` (max sum: the longest array with the largest value,
  or the shortest when the largest value is not positive), `tryType {type}` (the sum flies into that box: fits → green snap, too big →
  spills out with a red crack), `addValue` (odometer: adds the next of `values` as int32, showing the
  wrap: 2,000,000,000 + 1,000,000,000 → −1,294,967,296)
- placeholders: `{min}`, `{max}`, `{sum}`, `{intMax}`, `{longMax}`, `{odometer}`, `{trueSum}`,
  `{arrayLen}`, `{fill}`, `{fits}` ("fits" / "does not fit")

#### 5. `memory`: space complexity
RAM drawn as rows of 4-byte cells. Each variable takes cells (int 1 cell, long 2, an array of N ints
N cells). Three zones, coloured like the notes: **input** and **output** red, **extra (auxiliary)**
blue. A running byte counter per zone and an N dial.
- params: `n`, `items: { name, decl, bytes (expr), kind: "input" | "output" | "aux", line? }[]`
  (same fields as `space-tally`, so the two always agree)
- state: `n`, `allocated` (item names), bytes per zone, `aux`, `total`
- anchors: `input`, `output`, `aux`, `item:<name>`, `dial`, `total`
- actions: `alloc {name}` (cells light up in that zone; line highlighted in the code panel if
  `line`), `setN {n}` (arrays grow or shrink; fixed variables stay; the aux counter animates),
  `sum` (aux total with Big O)
- placeholders: `{bytes:<name>}`, `{aux}`, `{total}`, `{input}`, `{output}`, `{n}`, `{auxBigO}`

#### 6. `halving-rows`: a value halved until it reaches 1
`while(i > 1){ i = i/2; }` as rows of blocks, one row per value of i (N, N/2, …, 1, integer
division as in the code). Rows still to come wait at 14% opacity; the current row is ink, earlier
rows soft ink. A counter card shows the halvings and, at the end, the failed check (`1 > 1 ✗`).
- params: `n` (1–64), `var?` (default `i`)
- state: `n`, `value`, `prev`, `halvings`, `shown` (rows drawn), `check` (e.g. `8 > 1`),
  `checkResult`, `done`
- anchors: `rows`, `counter`, `row:<k>`
- actions: `start` (i = N, first row), `halve` (i = i/2, next row, one more halving; done when the
  check fails)
- placeholders: `{n}`, `{value}`, `{prev}`, `{halvings}`, `{check}`, `{checkResult}`

#### 7. `grid-fill`: a nested loop as a grid
A rows × cols grid of cells labelled `i,j`, with row labels `i = 1…` and the header `j = 1 … cols →`.
Each inner iteration fills the next cell, row by row; the current cell is ink with white text.
Counter card: inner iterations, `i=… j=…`, ending with `= N²`.
- params: `rows`, `cols` (1–8)
- state: `rows`, `cols`, `total`, `filled`, `i`, `j`, `rowDone`, `done`
- anchors: `grid`, `counter`, `row:<k>`
- actions: `fill` (one cell), `fillRow` (to the end of the current row)
- placeholders: `{filled}`, `{i}`, `{j}`, `{total}`, `{rows}`, `{cols}`

#### 8. `call-stack`: function calls as boxes
The call-stack boxes of Class 6.5 (LESSON_FORMAT.md, `callStack: "boxes"`) as a scene: a stack
outline open at the top, one box per call (newest on top, ink border), the call on the left and
its own variables on the right. A box that returns turns green and shows `returns <value>`;
popping removes it. Counter card: the depth.
- params: none
- state: `frames` (`{ call, vars, returns }`, bottom first), `depth`, `top`, `returned`
- anchors: `stack`, `counter`, `top`
- actions: `push {call, vars}`, `set {vars}` (the top box's variables), `ret {value}`, `pop
  {vars?}` (removes the top box; `vars` updates the box below, e.g. `a = 24`)
- placeholders: `{depth}`, `{top}`, `{returned}`

#### 9. `nested-rows`: a two-level loop as rows of cubes (UI v2.4)
Built from the step's own numbers, not written in a learn file: every two-level `loop-run` (the
loop simulator's rows) and every `code-run` with `view: "iterations"` (the table of a real run).
An isometric floor; each row is one value of the outer variable with an `i=…` tile (current ink,
done soft ink, not yet 45%); each cube is one inner round with the inner value on its top (the
current cube purple). More than 12 cubes in a row stack in towers of 5; more than 10 rows: the
first 8, a "⋮" row, then the last, and the bubble says so. The old table stays under `Table`.
- params: `outerVar`, `innerVar`, `rows: { outer, inner[], count? }[]`, `lines?: { outer, inner, body }`
- state: `row`, `cube`, `phase`, `ov`, `iv`, `first`, `count`, `rowSize`, `outer`, `inner`,
  `total` (= outer + inner, as in the notes), `skippedRows`, `skippedInner`
- anchors: `floor`, `counter`, `row:<k>`
- actions: `row {row}`, `cube`, `end`, `gap {from, to}`, `done` (generated, with sentences and
  code lines, by `nestedRowsBeats`)
- golden: `src/scenes/nested-rows/machine.test.ts` (Class 4 n1, n4, n8, hw1–hw4)

Beats may carry `line` (1-based line of the scene's code) so a code view can follow the beat; the
home showcase (docs/HOME_V2_3.md) uses it for its Code view.

## Theory pages (`src/concepts/<id>.md`)

Markdown with front matter and a few directives. The whole page is added content, **except** the
notes blocks, which are the mentor's lines pulled from the lesson files (never copied by hand).

Front matter:
```yaml
id: instructions-and-tle
title: Instructions, the 10⁸ rule and TLE
classes: [class-06]
prerequisites: [iteration]
next: [constant-time, constraints]
readingMinutes: auto
```

Fixed section order (the page shows a small table of contents from the `##` headings):
1. `## In one line`
2. `## What it is`
3. `## Why it exists`
4. `## The idea (analogy)`
5. `## How it works inside`
6. `## Worked examples` (at least 2)
7. `## Common mistakes`
8. `## In exams and interviews`
9. `## Recap` (bullet list, ≤ 7 bullets)
10. `## Check yourself` (2–5 `check` blocks, at least one "thinking" question)
11. `## Connected ideas` (links to other concepts / later classes)

Directives:
- `::notes{lesson="class-06" step="tle-assume"}`: renders that step's `notes` verbatim, in the notes'
  style, with "Class 6 · page 3 ↗" linking to the step. `check:concepts` fails if the step does not
  exist.
- `::scene{lesson="class-06" step="tle-assume"}`: embeds that step's scene (same component, same
  bubbles, its own controls).
- `::playground{lesson="class-06" step="tle-count"}`: a "Try it in the playground" button with that
  step's code.
- ```` ```c run ```` / ```` ```cpp run ```` code blocks with an `expect` line after them
  (`<!-- expect: 30 -->`): `check:concepts` runs the code with the interpreter and fails if the
  output differs. Plain ```` ```c ```` blocks are only shown.
- `:::check` … `:::`: a small question. Inside, YAML: `q`, `options`, `correct`, `why`. Same widget
  as practice MCQs. Answers hidden until chosen.
- `:::note` … `:::`: a highlighted tip box ("Remember").

Rendering: our own small Markdown renderer (or `markdown-it` with these directives as plugins). No
raw HTML from the file. Tables, lists, `code`, **bold**, headings. Math uses the same Unicode
style as the lessons (10⁸, N², log₂N).

## Validation (`npm run check:learn`, part of `npm test`)
- Every learn file's `lesson` exists; every step id exists in that lesson; every concept id has a
  file.
- Scenes: `kind` is one of the five; params match the kind; every `do` is an action of the kind;
  every `at` is an anchor of the kind; every placeholder in `say` exists in that kind's state;
  checkpoint `correct` is a valid index and `replayFrom` < the checkpoint's beat index.
- Golden: for every scene in `tests/scene-golden.json`, run the state machine and compare the state
  after each beat (numbers exactly; BigInt as strings) and the rendered `say` text (placeholders
  filled) with the golden. 0 differences.
- `memory` scenes: for N = 1 … 30 their aux / total bytes equal the step's `space-tally` totals.
- Concept pages: front matter complete; sections present and in order; every `::notes`, `::scene`,
  `::playground` reference exists; every `run` block produces its `expect`; every `check` has a valid
  `correct`.
- No silent beats: every beat has `say` (or a `checkpoint`).
