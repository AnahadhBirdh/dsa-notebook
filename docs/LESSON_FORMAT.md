# Lesson file format (schemaVersion 1)

One JSON file per class: `src/lessons/class-NN.json` (NN = two-digit class number, e.g. `class-00.json`).
This document is the source of truth. `src/types/lesson.ts` and `src/lib/lessonSchema.ts` must match it.

`?` after a field name = optional.

## Lesson (top level)

| Field | Type | Meaning |
|---|---|---|
| `schemaVersion` | `1` | Format version |
| `id` | string | Same as the file name without `.json`, e.g. `"class-00"` |
| `classNumber` | number | Class number from the notes; lessons are sorted by this |
| `title` | string | Lesson title |
| `source` | `{ file: string, pages: number, language: string }` | Original notes file, page count, code language |
| `conventions?` | object of strings | Human notes about the format; the app ignores it |
| `sections` | Section[] | At least 1 |
| `practice?` | Practice | Practice questions shown at the end |
| `datasets?` | object | Named data shared by several steps (e.g. a big table), so it is written once. A diagram refers to it by name (`dataset`) |

## Section

| Field | Type |
|---|---|
| `id` | string, unique in the lesson |
| `title` | string |
| `steps` | Step[] (at least 1) |

## Step

| Field | Type | Meaning |
|---|---|---|
| `id` | string, unique in the lesson | Used by interactions to refer to steps |
| `title` | string | Step heading |
| `tag` | string | Small chip: `INTRO`, `CONCEPT`, `THINK`, `PREREQUISITE`, `EXAMPLE`, `OBSERVATION`, `PROOF`, `CONCLUSION`, `OVERVIEW` (more may be added; render any string) |
| `source` | `{ page: number, note?: string }` | Page in the original PDF. `note` explains anything special |
| `notes` | string[] (at least 1, unless `extraOnly`) | **Mentor's content.** One string per line. Render verbatim |
| `extra?` | string[] | **Added content, not in the notes.** Always render inside the labeled Extra box |
| `extraOnly?` | boolean | The whole step is added content (e.g. an interactive "Try it" step). `notes` is `[]`. The app labels the whole step "Extra — not from class notes" and hides it in Notes only mode |
| `reviewFlag?` | string | Question for the mentor. Visible only in Review mode |
| `interaction?` | Interaction | See below |
| `code?` | `{ language: string, content: string, source?: string }` | Code from the notes. `content` uses `\n` for new lines. Shown with line numbers in the step panel; a diagram with `codeSync` highlights its lines |
| `diagram` | Diagram | What to draw for this step |

## Interaction

- `{ "type": "poll", "options": string[], "revealAnswerAtStep": string }`
  The reader picks one option (stored in local state + localStorage). The answer is not shown here.
- `{ "type": "poll-reveal", "pollStep": string, "correct": string }`
  Shows the correct answer of the poll in step `pollStep`, and what the reader chose earlier.

## Diagram types

Every diagram has `type`. Optional on all types: `filledByExtra?: boolean`: the diagram shows values
that are not written in the notes (they came from `extra`). In Review mode, outline such diagrams and
label them "Diagram values added (Extra)".

### Animation (shared by all animated types)

Animated types build a list of **frames** (from their props) and play them in order.
- `animation?`: `{ autoplay?: boolean (default true), intervalMs?: number (default 900) }`
- Every animated diagram shows one control bar under it: ⏮ Restart · ◀ Prev frame · ▶ Play / ⏸ Pause
  · ▶| Next frame · a frame counter ("3 / 9") · speed (0.5× / 1× / 2×).
- When the step opens: if `autoplay`, play once from frame 1 and stop on the last frame.
  Otherwise show frame 1 and wait for Play.
- `prefers-reduced-motion`: never autoplay; jump to the last frame; transitions become instant.
- The current frame's `caption` (if the type has one) is shown under the diagram and announced with
  `aria-live`.
- Leaving the step stops the animation. Coming back restarts it.
- Animated types: `card-sort`, `grouping`, `stack`, `derivation`, `factor-scan`, `factor-pairs`,
  `trace-table`, `time-compare`. (`algo-race` has its own controls.)

### `agenda`
A vertical list of numbered cards.
- `items`: string[]
- `active?`: number (index to emphasize)
- `highlightItem?`: number, `highlightLabel?`: string (green highlighter on that item + small label)

### `poll`
No props. Draws the options of the step's `interaction` (`poll`) as large choice cards, or the
revealed result (`poll-reveal`), with the correct option highlighted in green.

### `factor-columns`
Columns of factors side by side, one column per number, factors listed top to bottom.
- `columns`: `{ number: number, factors: number[], label?: string }[]` (may be empty: then show an
  empty "a" and "b" column as a placeholder for the definition step)
- `highlight?`: number: draw a green highlighter across this factor in every column
- `result?`: number: show `= result` badge (e.g. "gcd = 6")
- `crossOut?`: `{ column: number, factors: number[], reason: string }`: strike these factors in that
  column and show `reason` as a small note

### `number-line`
A horizontal line with labeled points, left to right in array order.
- `items`: `{ label: string, kind?: "prime" | "marker" | "gap", highlighted?: boolean }[]`
  - `prime`: round token; `marker`: plain label (like X, Y); `gap`: an ellipsis "…" with no token;
    no kind: plain number token
  - `highlighted`: green highlighter around that item
- `highlightRange?`: `[from, to]` item indexes: draw a blue band behind these items (the "known primes")
- `pairs?`: `[i, j][]`: bracket pairs of items; `pairLabel?`: text on each bracket
- `arrow?`: `{ from: number, to: number, label: string }`: curved arrow above the line
- `verdict?`: string: a red stamp (e.g. "Contradiction")

### `module-map`
The course roadmap.
- `groups`: `{ name: string, items: string[] }[]`: one column/card per group, numbered items

### `timeline`
No props. Draws the step's `notes` lines as a simple vertical timeline.

### `card-sort` (animated)
Steps of a task on cards: first jumbled, then in the right order.
- `title?`: string shown above the cards
- `cards`: string[]: the cards in their **jumbled** order, as in the notes
- `order`: string[]: the same cards in the **correct** order
- `state`: `"jumbled" | "sorted"`
  - `jumbled`: cards laid out in `cards` order (two columns on desktop, one on phones).
  - `sorted`: frames = cards move one by one from their jumbled place into a single numbered column in
    `order` (shared-layout animation, so each card visibly travels). Last frame: all numbered 1…n.
- `interactive?`: boolean (only with `jumbled`): the reader taps cards in the order they think is
  right; each tapped card gets the next number. "Check" marks each position ✓ (green) or ✗ (red);
  "Reset" clears. Never reveals the answer here: the next step does that.

### `grouping` (animated)
Things start in one messy pile, then fly into their groups.
- `pileLabel?`: string (label of the pile)
- `groups`: `{ name: string, items: string[] }[]`
- `columns?`: number: grid columns for the groups (default 2; at most 2, compact, on phones)
- `startGrouped?`: boolean: skip the pile and start with items already in their groups
- `legend?`: `{ from: string, to: string }[]`: an analogy key shown beside the grid ("House → Memory");
  frames reveal one legend row at a time
- Frames: frame 1 = all items scattered in the pile (slightly rotated, overlapping); then one frame per
  group: that group's items fly into its box and the box lights up.

### `stack` (animated)
A vertical container open at the top (like the notes' drawing of a pile of plates).
- `topLabel?`: string: label with an arrow at the open end (e.g. "Top")
- `frames`: `{ items: string[] (bottom → top), waiting?: string[], action?: "push" | "pop",
  actionItem?: string, caption?: string, extra?: boolean }[]` (at least 1)
  - `waiting`: plates drawn outside, to the right, waiting to go in
  - `push`: `actionItem` animates from the waiting area down into the top slot
  - `pop`: `actionItem` animates up out of the top and fades away
  - `extra: true`: this frame is not in the notes; show a small "Extra" chip on it
- Plates are ellipses with a number, like the notes' drawing.

### `derivation` (animated)
Lines of reasoning or math that appear one at a time, each joined to the next by a small ↓.
- `lines`: `{ text: string, highlight?: "green" | "orange" | "red" | "blue", note?: string }[]`
  - `highlight`: a highlighter mark behind that line, in that color (green = the result)
  - `note`: small grey text to the right (e.g. "Extra example")
- Frames: one per line. Write math as plain text with Unicode (², √, ≤, ×, ÷, →).
  Text like `10^8` is rendered with a superscript (`10⁸`): only for `^` followed by digits, by a
  bracketed group like `^(m−n)`, or by a single letter like `a^m` (display only; the same rule
  applies to step titles, `notes`, `extra` and diagram text).

### `factor-scan` (animated, computed)
A strip of the numbers 1…n with a pointer `i` moving along it, a counter `c`, and an iteration counter.
The renderer **computes** the frames from `n` and `mode` (no frames in the file), so the values are
always right.
- `n`: number (1 ≤ n ≤ 64, so the strip fits)
- `mode`:
  - `"brute"`: i = 1 … n. Each frame: pointer on i; show `n % i = r`; if r == 0 the cell turns green
    and `c` goes up by 1. Final frame: "return c" with the total.
  - `"pairs"`: i = 1 while i·i ≤ n. Each frame: pointer on i, show `i*i = …  ≤ n ✓`; if n % i == 0,
    light **both** i and n/i, joined by an arc: `c += 2`, or `c += 1` with a note "i == N/i" when
    they are equal. Cells above √n are drawn faded. Final frame: i·i > n → "stop", "return c".
- `highlightEnds?`: boolean: give 1 and n a ring and the label "always factors"
- `codeSync?`: `{ init?, loop?, check?, count?, countOne?, countTwo?, return?: number }`: line
  numbers (1-based) in the step's `code.content`. On each frame, highlight the matching line:
  `init` on the first frame, `loop` when i moves, `check` while testing `n % i`, `count` (brute) /
  `countOne` / `countTwo` (pairs) when c changes, `return` on the last frame. Requires `step.code`.
- Always show "iterations: k" counting loop runs, so readers see N vs √N.

### `factor-pairs` (animated, computed)
The factor pairs (i, n/i) of n, computed by the renderer.
- `n`: number (1 ≤ n ≤ 10,000)
- `view`:
  - `"arcs"`: the factors on a number line in increasing order; frames draw one arc per pair from the
    outside in (1 ↔ n first). A square's middle factor gets a small loop.
  - `"table"`: rows `i | ≤ or > | n/i` for every factor i in increasing order, one row per frame. Rows
    where i ≤ n/i sit in a green block; rows where i > n/i are red. In the last frame, thin lines join
    each red row to the green row with the same pair (e.g. 6 > 4 ↔ 4 ≤ 6).
- `focus?`: number: a factor whose pair is emphasized (thicker arc / bold row) with the label
  "i = focus, N/i = n/focus"

### `trace-table` (animated)
A dry-run table, revealed one row per frame. Values are written in the file, exactly as in the notes.
- `header?`: string above the table (e.g. "N = 15, c = 0")
- `columns`: string[]
- `rows`: `{ cells: string[], status?: "ok" | "false" | "break" | "error", markCell?: number }[]`
  - `false`: the cell at `markCell` gets a red mark (condition not met; nothing happens)
  - `break`: red mark on `markCell`, a "break" stamp, and the loop ends
  - `error`: red mark on `markCell` and a ✗: a wrong result
- `footer?`: string shown after the last row (e.g. the return value)
- `fix?`: string: after an `error` row, a final frame shows this correction in green below the table

### `time-compare` (animated)
Rows of input → iterations → execution time, with a bar per row on a **log scale of seconds**, so
10 sec and 317 years can share one picture.
- `rows`: `{ input: string, iterations: string, time: string, seconds: number, approach?: string,
  source?: number, ladder?: string[] }[]`
  - `seconds`: the time in seconds, used only for the bar length
  - `approach`: label shown on the row (e.g. which code)
  - `source`: page number, if the row comes from a different page than the step
  - `ladder`: small labels drawn as a chain under the row ("1st → 2nd → …")
- `footnote?`: string under the rows
- Frames: one per row: the row appears, then its bar grows. Add a fixed axis with marks at
  1 sec, 1 min, 1 hour, 1 day, 1 year, 100 years.

### `graph-fire` (animated, computed)
The "Fire at Petrol Bunk" map: bunks (nodes) joined by petrol pipes (edges). Fire burns along a pipe
at 1 km per minute. The renderer **computes** every blast time (Dijkstra's algorithm) from the edges,
so the values are always right.
- `nodes`: `{ id: string, x: number, y: number }[]`: x and y from 0 to 100 (positions traced from the
  notes' drawing). Drawn as green circles, like the notes.
- `edges`: `{ from: string, to: string, w: number }[]`: undirected pipes; `w` > 0 is the length in km
- `source`: node id that blasts at t = 0
- `edgeLabelSuffix?`: string added after each length (the notes write "5k")
- `labels?`: `{ [id]: string }`: display names (e.g. `P1`); default is the id
- `labelPrefix?`: string before each time (default `"t="`; the Dijkstra step uses `"d:"`)
- `sourceLabel?`: badge on the source (e.g. `"S:"`, drawn as a box, like the notes)
- `showLegend?`: boolean: a key: green circle = petrol pump, double line = petrol pipe, "1 km / min"
- `showTable?`: boolean: the notes' table `# bunks : b1 b2 …` / `Time : …`, filled in as bunks blast
- `focusNode?`: node id: zoom the story on this bunk: show every fire heading to it with its arrival
  time, and mark the first one "wins"
- `interactiveSource?`: boolean: tap a node to make it the source and restart (for `extraOnly` steps)
- `mode`:
  - `"fire"`: a clock runs from t = 0. Fire travels along each pipe at 1 km/min as an orange glow that
    moves along the double line. A bunk blasts (red halo, small burst) when the first fire arrives.
    While a fire is on its way, the target bunk shows its **expected** time; if a faster fire starts
    later, the old time is struck through and the new one written next to it (exactly like the notes:
    `t = 40 → 35`). Frames = each blast event; between frames the clock and the flames move smoothly.
  - `"steps"`: Dijkstra step by step, as in the notes' "# Steps": each frame = (1) blast the unblasted
    bunk with the least time (highlight it), (2) update the times of its neighbours. Every bunk keeps
    its history of times, old ones struck through (b5: ~~45~~ ~~37~~ 30). Caption says which step.
  - `"distances"`: final state: each node shows `labelPrefix + distance`, the edges that give each
    shortest distance are drawn thick (shortest-path tree), the source has `sourceLabel`. Frames
    reveal one node per frame in blast order.
- Unit-test the computed times against the notes: Ex1 (0, 5, 15, 25), Ex2 (0, 10, 35, 30), Ex3
  (0, 7, 15, 5, 30, 25), and the update histories b2 10→7, b5 45→37→30, b6 27→25 (Ex3), b3 40→35 (Ex2).

### `syllabus` (interactive)
An explorer for the course plan table.
- `dataset`: name of a lesson dataset shaped `{ modules: { name, page, classes: { name, page,
  subtopics: string[] }[] }[] }`
- `focusModule?`: module name: open this module and scroll to it; others stay closed
- `search?`: boolean: a search box that filters classes and subtopics as you type, highlighting matches
- `lessonLinks?`: `{ class: string, lessonId: string }[]`: classes that have a lesson in the app get an
  "In this app →" chip linking to it
- Layout: one card per module (number, name, class count); open it to see its classes as a numbered
  list, each with its subtopics as small chips. Classes whose name contains "[Master Class]" get a
  star badge, and the text "[Master Class]" is shown as that badge rather than in the name.
  Each class shows its source page in Review mode.
- Not animated: opening a module slides it open (200 ms).

### `algo-race` (interactive, own controls; for `extraOnly` steps)
Two codes counting the factors of N side by side.
- `defaultN`: number
- `animateUpTo`: number: for N ≤ this, run both as live `factor-scan`-style strips (brute and pairs)
  in step, showing iterations and c for each; the pairs one finishes first
- `maxExponent`: number: the reader can also pick N = 10^k for k up to this; then show numbers only:
  iterations (N vs √N) and time at 10^8 iterations/sec, using the same log bars as `time-compare`
- Input: a number field (1 … `animateUpTo`) and a "10^k" slider. Both answers must agree (same c).

## Practice

| Field | Type |
|---|---|
| `label` | string (e.g. "Extra") |
| `note` | string (shown under the heading) |
| `questions` | `{ level: "easy" \| "medium" \| "hard" \| "thinking", q: string, answer: string }[]` |

Answers are hidden behind a "Show answer" button.

## Validation rules (enforced by `npm run check:lessons`)

- Matches the shapes above; unknown fields are an error (so typos are caught).
- `id` equals the file name; step ids and section ids are unique within a lesson.
- Every `interaction.revealAnswerAtStep` / `pollStep` refers to an existing step id.
- `factor-columns`: if `highlight` is set, it appears in every column's `factors`.
- Index fields (`active`, `highlightItem`, `highlightRange`, `pairs`, `arrow`, `crossOut.column`)
  are inside their array bounds.
- `source.page` is between 1 and `lesson.source.pages`.
- `notes` is empty if and only if `extraOnly` is true.
- `card-sort`: `order` has exactly the same strings as `cards`; `interactive` only with `jumbled`.
- `stack`: at least one frame; `actionItem` is set whenever `action` is set.
- `factor-scan`: `n` in 1…64; if `codeSync` is set, the step has `code` and every line number is within
  its line count.
- `factor-pairs`: `n` in 1…10,000; `focus` (if set) divides `n`.
- `trace-table`: every row has exactly as many `cells` as `columns`; `markCell` is a valid index.
- `time-compare`: `seconds` > 0.
- `graph-fire`: node ids unique; every edge joins existing nodes; `w` > 0; `source`, `focusNode` and
  every key of `labels` are node ids; the graph is connected.
- `syllabus`: `dataset` names an existing entry in `lesson.datasets`; `focusModule` (if set) is one of
  its module names; every `lessonLinks[].class` is one of its class names.
