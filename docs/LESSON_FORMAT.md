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
| `roadmap?` | `{ page: number, diagram: module-map }` | The course roadmap from the notes, for the home page's journey, when it is not shown as a step (Class 0 keeps it here). A `module-map` step, if there is one, still comes first |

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
| `title` | string | Step heading. Also shown as the step's name in the step list |
| `intro?` | string | One sentence (at most 120 characters, content check): what this step is about ("Worked example: finding gcd(10, 20) by listing factors."). Shown right under the title in a softer "Guide" style. It is added content: outlined in Review mode |
| `tag` | string | Small chip: `INTRO`, `CONCEPT`, `THINK`, `PREREQUISITE`, `EXAMPLE`, `OBSERVATION`, `PROOF`, `CONCLUSION`, `OVERVIEW` (more may be added; render any string) |
| `source` | `{ page: number, note?: string }` | Page in the original PDF. `note` explains anything special, including app comments about the notes ("The i-table … are left blank in the notes."): those never go in `notes` (content check). The step panel shows the note in plain text under the notes card |
| `notes` | string[] (at least 1, unless `extraOnly`) | **Mentor's content.** One string per line. Render verbatim |
| `extra?` | (string \| `{ text, kind }`)[] | **Added content, not in the notes.** Shown together with the notes in Explanation. Each item is a string or `{ "text": "…", "kind": "picture" \| "remember" \| "watch" \| "cpp" \| "extra" }`; the kind picks its small card in the step panel (PICTURE IT, REMEMBER, WATCH OUT, IN C++; default EXTRA). At most 220 characters per item (content check) |
| `answer?` | string[] | One idea per item, each starting with a short lead ending in `:` or `→`, at most 220 characters (content check). Added explanation that **gives away the answer** of a question or homework step (Extra). Hidden behind the step's `predict` interaction until the student answers, or until they press "Show answer". Same style as `extra` |
| `extraOnly?` | boolean | The whole step is added content (e.g. an interactive "Try it" step). `notes` is `[]`. The app shows its explanation directly |
| `reviewFlag?` | string | Question for the mentor. Visible only in Review mode |
| `interaction?` | Interaction | See below |
| `code?` | `{ language: string, content: string, source?: string }` | Code from the notes. `content` uses `\n` for new lines. Shown with line numbers in the step panel; a diagram with `codeSync` highlights its lines |
| `diagram` | Diagram | What to draw for this step |
| `complexity?` | `{ time: Target, space: Target }` | The target ("what it should be") for this step's code, used by the playground's comparison card. `Target` = `{ value: string, source: "notes" \| "extra", page?: number, basis?: string }`: `value` is Big-O text ("O(√N)"); `source: "notes"` only when the notes state it (with `page` and the notes' words in `basis`), otherwise `"extra"`. See docs/COMPLEXITY.md |
| `problem?` | object | How to test student versions of this step's code: `{ reference?: string (code; default: this step's code), constraints?: { [param]: [min, max] }, edgeCases?: { [param]: value }[], tests?: { args: { [param]: value }, expect?: value }[], inputs?: { [param]: string[] } (generators for arrays/strings: "random", "sorted", "reverse", "equal", "missing", …) }`. See docs/COMPLEXITY.md "What it should be" |

## Interaction

- `{ "type": "poll", "options": string[], "revealAnswerAtStep": string }`
  The reader picks one option (stored in local state + localStorage). The answer is not shown here.
- `{ "type": "poll-reveal", "pollStep": string, "correct": string }`
- `{ "type": "predict", "question": string, "options": string[], "correct": number, "why"?: string }`
  "Guess first" for exercises and homework: the student picks an option, then the app reveals
  whether it was right (with `why` if given), unhides `answer`, and unlocks the diagram's Play.
  "Show answer" is always available (no guessing forced). The choice is remembered per step.
  Narration: before: "Make a guess first: {question}"; right: "**Correct!** {why}"; wrong:
  "Not quite: the answer is **{options[correct]}**. {why}"; skipped: "The answer is **{options[correct]}**. {why}".
  Shows the correct answer of the poll in step `pollStep`, and what the reader chose earlier.

## Diagram types

Every diagram has `type`. Optional on all types: `filledByExtra?: boolean`: the diagram shows values
that are not written in the notes (they came from `extra`). This field records provenance.
Also optional on all types (UI v2.4): `key?: string[]`, 1–3 lines of at most 60 characters, the
"How to read it" key in the corner of the scene; without it the type's default is shown
(`src/lib/howToRead.ts`).

### Animation (shared by all animated types)

Animated types build a list of **frames** (from their props) and play them in order.
- `animation?`: `{ autoplay?: boolean (default true), intervalMs?: number (default 900), intro?: string }`
  (`intro`: the narration shown on frame 1; see "Narration")
- Every animated diagram shows one control bar under it: ⏮ Restart · ◀ Prev frame · ▶ Play / ⏸ Pause
  · ▶| Next frame · a frame counter ("3 / 9") · speed (0.5× / 1× / 2×).
- When the step opens: if `autoplay`, play once from frame 1 and stop on the last frame.
  Otherwise show frame 1 and wait for Play.
- `prefers-reduced-motion`: never autoplay; jump to the last frame; transitions become instant.
- The current frame's `caption` (if the type has one) is shown under the diagram and announced with
  `aria-live`.
- Leaving the step stops the animation. Coming back restarts it.
- Animated types: `factor-columns`, `card-sort`, `grouping`, `stack`, `derivation`, `factor-scan`,
  `factor-pairs`, `trace-table`, `time-compare`, `graph-fire`, `env-compare`, `power-ladder`,
  `pair-sum`, `loop-run`, `code-run`, `growth-chart`, `order-ladder`, `term-share`, `space-tally`, `tle-check`. (`algo-race` has
  its own controls.)

### Narration (every animated diagram explains itself)

**Rule: no silent frames.** Every frame of every animated or interactive diagram has narration. Only
static diagrams (`agenda`, `module-map`, `timeline`, `syllabus`, `io-box`, and `number-line` without a `script`)
have none. `check:lessons` fails if a data-driven frame has no `say`, and a unit test runs every
computed type on every lesson and fails if any frame's narration is empty.

**Override:** any animated diagram may have `narration?: string[]`, one string per frame, which
replaces the computed text (for when the template does not fit the step, e.g. a factor-columns used to
explain primes). Its length must equal the diagram's frame count.

The goal: a beginner who only watches the animation and reads the narration understands **what is
happening and why**, frame by frame.
- Every animated diagram has a **narration box** directly under the picture (above the controls):
  1–3 short sentences for the current frame, in plain words. It replaces the old one-line caption.
- Words that name a value that just changed are bold, and that value flashes in the picture at the
  same moment (e.g. "c goes from **2** to **3**" while the c counter flashes).
- Where the narration text comes from:
  1. **Computed types** (`factor-columns`, `card-sort` sorted, `factor-scan`, `factor-pairs`,
     `graph-fire`, `algo-race`, `power-ladder`, `pair-sum`, `loop-run`, `growth-chart`, `order-ladder`,
     `term-share`, `space-tally`, `tle-check`) build it from the templates in "Narration templates" below, using
     the real values of that frame. Never hand-write these in components.
  2. **Data types** read it from the lesson file: a `say` string on the frame's item (a derivation
     line, a trace-table row, a grouping group, a time-compare row, a stack frame's `caption`). If an
     item has no `say`, the box shows nothing for that frame.
  3. Frame 1 of every animated diagram may have an opening line: `animation.intro` (string), e.g.
     "Press Play and watch i walk along the numbers." If absent, show "Press ▶ to start, or use ▶|
     to go one step at a time." when the diagram is not autoplaying.
- Pace: with narration, default `intervalMs` is at least 1800 ms, so there is time to read. Speed
  buttons still apply. A "Step by step" toggle (default ON for steps that have `code`) turns
  autoplay off so the reader presses ▶| for each frame.
- Narration is part of the guide, not the mentor's notes: it is shown in the guide style and
  outlined in Review mode.
- Screen readers: the narration box is the `aria-live` region.

### Variables panel (code steps)

When a diagram has `codeSync`, show a **Variables** panel beside the code: one row per variable the
code uses, with its current value, e.g. `N = 10`, `i = 3`, `c = 2`, plus the expression being
tested in that frame (`N % i = 1`, `i*i = 9`). A value that changes this frame flashes and shows its
old value struck through for one frame (`c: ~~2~~ 3`). Variables that do not exist yet show "—".

### Narration templates

`{x}` = the value in that frame. Use exactly this wording (the mentor reviews it once, here).

**factor-columns** (frames, in order: 1 list factors of a; 2 list factors of b; 3 mark common, only if
`highlight` or `crossOut` is set; 4 result, only if `result` is set. Empty `columns`: 1 frame)
1. "Factors of {a}: every number that divides {a} with no remainder: {list a}."
2. "Factors of {b}: {list b}."
3. "Factors in both lists: {common}." (if `crossOut`: "{crossed} are factors of {a} but do not divide {b}, so they are crossed out.")
4. "The highest common factor is **{result}**, so gcd({a}, {b}) = **{result}**." (no result: skip)

**card-sort** (`sorted`, one frame per card)
- "{ordinal} step: **{card}**." followed by the card's `reasons[k]` if the diagram has `reasons`.
- Last frame: "All {n} steps are in order. Same steps as before, now an algorithm."

**factor-scan**, mode `brute` (one event per frame)
- init: "We start with **c = 0**. c will count the factors we find."
- loop: "Next loop round: **i = {i}**. Is i <= N ({i} <= {n})? Yes, so we go inside the loop."
- check, factor: "Check {n} % {i}: {n} ÷ {i} = {q} with remainder **0**. It divides exactly, so **{i} is a factor**."
- check, not a factor: "Check {n} % {i}: {n} ÷ {i} = {q} with remainder **{r}**. Not 0, so {i} is not a factor. Nothing changes."
- count: "c++ → c goes from **{c-1}** to **{c}**."
- loop end: "i becomes {n+1}. Is {n+1} <= {n}? No, so the loop stops."
- return: "return c → **{c}**. {n} has {c} factors, and the loop ran {n} times: N iterations."

**factor-scan**, mode `pairs`
- init: as above.
- loop: "Next loop round: **i = {i}**. Is i*i <= N? {i}×{i} = {i*i} <= {n}. Yes, so we go inside."
- check, factor, i ≠ n/i: "{n} % {i} = 0, so {i} is a factor, and so is its partner {n} / {i} = **{n/i}**. Two factors found at once."
- check, factor, i = n/i: "{n} % {i} = 0, and {n} / {i} = {i}: the partner is the **same number**. Count it only once."
- check, not a factor: "{n} % {i} = {r}. Not 0, so neither {i} nor a partner is a factor."
- countTwo: "c = c + 2 → c goes from **{c-2}** to **{c}** (counting {i} and {n/i})."
- countOne: "c = c + 1 → c goes from **{c-1}** to **{c}** (counting {i} once)."
- stop: "Next, i = {i}: {i}×{i} = {i*i} > {n}, so the loop stops. Every number above √{n} has already been counted as a partner."
- return: "return c → **{c}**. Only {iterations} loop rounds instead of {n}: that is the √N saving."

**factor-pairs**, view `table` (one row per frame)
- i <= n/i: "{i} × {n/i} = {n}. Is {i} <= {n/i}? **Yes**: this row goes in the green block."
- i > n/i: "{i} × {n/i} = {n}. Is {i} <= {n/i}? **No**. This pair is ({n/i}, {i}) again, already found above, just reversed."
- last frame: "Every pair below the green block repeats one above it. So we only need the rows where i <= N/i."

**factor-pairs**, view `arcs` (one pair per frame)
- "{i} × {n/i} = {n}: **{i}** and **{n/i}** are partners." (same: "{i} × {i} = {n}: {i} is its own partner.")

**graph-fire**, mode `fire`
- start: "t = 0: **{source}** blasts. Fire starts running into every pipe connected to it."
- fire sets out: "Fire leaves {u} towards {v}: {t_u} + {w} km = arrives at **t = {t}**."
- update (faster fire): "A faster fire is coming to {v}: {t_u} + {w} = **{t}**, earlier than {old}. {v}'s time changes {old} → **{t}**."
- slower fire: "Fire from {u} would reach {v} at {t}, but {v} already expects fire at {best}. Too late: ignore it."
- blast: "t = {t}: fire reaches **{v}** first (from {u}). {v} blasts."
- end: "All bunks have blasted. The table shows each blast time."

**graph-fire**, mode `steps`
- round: "Round {k}. Waiting bunks and their times: {list}. The least time is **{v} ({t})**, so we blast {v}."
- relax, better: "Neighbour {x}: {t} + {w} = {t2}, better than {old} → update {x} to **{t2}**."
- relax, not better: "Neighbour {x}: {t} + {w} = {t2}, not better than {old} → no change."
- relax, already blasted: "Neighbour {x} is already blasted. Skip."
- end: "Every bunk is blasted. Each time is now final."

**graph-fire**, mode `distances` (one node per frame, in blast order)
- "d({v}) = **{d}**: shortest route {route}." where route is e.g. "P1 → P4 → P3 (5 + 2)".

**poll** (`poll` interaction)
- before choosing: "Pick the answer you believe. There is no wrong guess yet: the proof will tell us."
- after choosing: "You picked **{choice}**. Keep it in mind: the answer comes at the end of the proof."

**poll** (`poll-reveal` interaction)
- chose correctly: "The answer is **{correct}**. You picked {choice}: right!"
- chose another: "The answer is **{correct}**. You picked {choice}; the proof above shows why it is {correct}."
- did not answer: "The answer is **{correct}**. (You did not answer the question at step {n}.)"

**card-sort** (`interactive`)
- start: "Tap the cards in the order you would do them."
- each tap: "**{card}** is your step {k}."
- after Check, some wrong: "**{m} of {n}** are in the right place. Green ones are right; tap Reset and try again."
- after Check, all right: "All {n} in the right order. That is an algorithm!"

**algo-race**
- while running: "countfactor has checked {i1} numbers (c = {c1}). countFactorsOpt has checked {i2} (c = {c2})."
- one finished: "countFactorsOpt finished in {i2} rounds. countfactor still has {n - i1} to go."
- both finished: "Both found **{c}** factors. Rounds: {n} vs {i2}."

### `agenda`
A vertical list of numbered cards.
- `items`: string[]
- `active?`: number (index to emphasize)
- `highlightItem?`: number, `highlightLabel?`: string (green highlighter on that item + small label)

### `poll`
No props. Draws the options of the step's `interaction` (`poll`) as large choice cards, or the
revealed result (`poll-reveal`), with the correct option highlighted in green.

### `factor-columns` (animated, narration computed)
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
- `bracket?`: `{ from: number, to: number, left: "[" | "(", right: "]" | ")" }`: a big bracket drawn
  around items `from`..`to` (indexes). `[` / `]` = that end is included (the item is inside the band);
  `(` / `)` = excluded (the item at that end is drawn outside the band, faded). Script key: `"bracket"`.
- `script?`: `{ show: string[], say: string }[]`: makes the number line **animated**: one frame per
  entry. Frame k shows everything listed in entries 1..k (cumulative), with the `say` as narration.
  Keys in `show`: `"item:i"` (reveal item i), `"band"` (the highlightRange band), `"pair:i"` (the i-th
  pair bracket), `"arrow"`, `"verdict"`, `"highlight:i"` (switch on item i's `highlighted` ring; an item
  with `highlighted: true` but no `highlight:i` key in the script is ringed from the start). `show`
  may be empty when a frame only adds narration. Items that are in the previous step and this one
  keep their place (key by label), so the proof builds up smoothly across steps.

### `module-map`
The course roadmap.
- `groups`: `{ name: string, items: string[], say?: string }[]` (`say`: narration when that group fills): one column/card per group, numbered items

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
- `reasons?`: string[]: one short reason per card, in `order` order, added to that card's narration
- `interactive?`: boolean (only with `jumbled`): the reader taps cards in the order they think is
  right; each tapped card gets the next number. "Check" marks each position ✓ (green) or ✗ (red);
  "Reset" clears. Never reveals the answer here: the next step does that.

### `grouping` (animated)
Things start in one messy pile, then fly into their groups.
- `pileLabel?`: string (label of the pile)
- `groups`: `{ name: string, items: string[], say?: string }[]` (`say`: narration when that group fills)
- `columns?`: number: grid columns for the groups (default 2; at most 2, compact, on phones)
- `startGrouped?`: boolean: skip the pile and start with items already in their groups
- `legend?`: `{ from: string, to: string, say: string }[]`: an analogy key shown beside the grid
  ("House → Memory"); frames reveal one legend row at a time, each with its `say`. With `startGrouped`,
  frame 1 is the arranged grid (its narration: `animation.intro`)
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
  - `extra: true`: this frame is not in the notes; kept as provenance
- Plates are ellipses with a number, like the notes' drawing.

### `derivation` (animated)
Lines of reasoning or math that appear one at a time, each joined to the next by a small ↓.
- `lines`: `{ text: string, highlight?: "green" | "orange" | "red" | "blue", note?: string, say?: string }[]`
  - `say`: narration for the frame where this line appears (why this line follows from the last)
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
- `columns`: string[] (`""` = a blank corner cell, as in the notes' tables; at least one heading)
- `rows`: `{ cells: string[], status?: "ok" | "false" | "break" | "error", markCell?: number, say?: string }[]`
  - `say`: narration for the frame where this row appears
  - `mine?`: never written in lesson files. "Change the numbers" (src/lib/ownNumbers.ts) adds the
    student's own example as a `mine` row, drawn highlighted with a "yours" tag
- `fixSay`: narration for the `fix` frame (required when `fix` is set)
- `footerSay`: narration for the footer frame (required when `footer` is set)
  - `false`: the cell at `markCell` gets a red mark (condition not met; nothing happens)
  - `break`: red mark on `markCell`, a "break" stamp, and the loop ends
  - `error`: red mark on `markCell` and a ✗: a wrong result
- `footer?`: string shown after the last row (e.g. the return value)
- `fix?`: string: after an `error` row, a final frame shows this correction in green below the table

### `time-compare` (animated)
Rows of input → iterations → execution time, with a bar per row on a **log scale of seconds**, so
10 sec and 317 years can share one picture.
- `rows`: `{ input: string, iterations: string, time: string, seconds: number, approach?: string,
  source?: number, ladder?: string[], say?: string }[]`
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

### `env-compare` (animated)
Two (or more) algorithms timed side by side while the conditions change, one row per frame.
- `columns`: `{ name: string }[]` (e.g. "Algo1: SwSort")
- `rows`: `{ cells: { time: string, env?: string, change?: string }[], say: string }[]`
  - one cell per column: `time` big ("15 sec"), `env` in braces under it ("{Windows XP}"), and
    `change` written on the arrow coming into this cell ("upgrading to Mac M5")
  - `say`: the row's narration
- Picture: one lane per column, rows stacked downwards with arrows between them, like the notes. When
  a time changes from the row above, it pulses; when the two lanes swap which is faster, a small
  "faster" crown moves to the other lane.

### `power-ladder` (animated, computed)
Explains a logarithm by climbing powers of the base.
- `base`: number (≥ 2), `target`: number (> 1)
- Frames: start at base¹, multiply by `base` each frame (base², base³ …), drawing a growing bar on a
  number line that also marks `target`. Stops when the power equals the target (exact) or first
  passes it (between two powers).
- Narration templates:
  - each power: "{base}^{k} = **{value}**." + (value < target: " Still less than {target}, keep multiplying by {base}.")
  - exact: "{base}^{k} = {target} exactly. So log{sub base}({target}) = **{k}**: we raise {base} to {k} to get {target}."
  - between: "{base}^{k} = {low} < {target} < {high} = {base}^{k+1}. So log{sub base}({target}) is {k}.something, **≈ {k}**."
  (`{sub base}` = the base as a subscript, e.g. log₂.)

### `pair-sum` (animated, computed)
The pairing trick for 1 + 2 + … + n.
- `n`: number, or the string `"N"` for the general version
- `show?`: number of terms drawn at each end (default 3); the middle is "…"
- Frames: (1) write S = 1 + 2 + 3 + … + n as boxes; (2) write S again backwards under it;
  (3)-(5) light up the first, second, third column: each pair adds to n + 1; (6) the last columns too:
  "every column is n + 1"; (7) there are n columns → 2S = n × (n + 1); (8) S = n(n + 1) / 2
  (= the number, if n is a number).
- Narration templates (with n a number; for "N" keep the letters, e.g. "N + 1"):
  1. "Write the sum the normal way: S = 1 + 2 + 3 + … + {n}."
  2. "Write the same sum backwards under it: S = {n} + {n-1} + … + 1."
  3. "Add the first column: 1 + {n} = **{n+1}**."
  4. "Second column: 2 + {n-1} = **{n+1}** again."
  5. "Third column: 3 + {n-2} = **{n+1}**. Every column gives the same total."
  6. "Even the last columns: {n} + 1 = **{n+1}**."
  7. "There are {n} columns, each worth {n+1}. Adding both rows: **2S = {n} × {n+1}**."
  8. "Divide by 2: **S = {n} × {n+1} / 2 = {result}**." (for "N": "Divide by 2: **S = N(N + 1) / 2**.")

### `loop-run` (animated, computed)
Runs the loops of a small piece of code and counts iterations. The renderer **simulates** the loops
with a sample value for N (and M), so every number is real.
- `n`: sample value used for N; `m?`: sample value for M
- `loops`: `Loop[]`: top-level loops, run one after another
- `Loop`: `{ var: string, kind?: "for" | "while", start: number | string, cond: "<" | "<=" | ">" | ">=",
  bound: number | string, update: "++" | "--" | "*2" | "/2", body?: Loop, declaredOutside?: boolean,
  label?: string }`
  - `start` and `bound` may be numbers or `"N"`, `"M"`, or the name of an outer loop's variable (`"i"`)
  - `body`: an inner loop that runs inside every iteration of this loop
  - `declaredOutside` (inner loops only): the variable is created once, before the outer loop, and
    is **not reset** each time (like `int l = 1;` above the `for`)
  - `label`: what the loop body prints, shown next to the loop (e.g. `print("Hello")`)
  - `/2` is integer division (as in C++)
- `compress?`: number: a loop that runs more than this many times shows its first 3 and last 2
  iterations, with one "… {k} more iterations …" frame between (default 12)
- `codeSync?`: `{ [var]: { check: number, update?: number, body?: number }, end?: number }`: lines in
  `step.code` to highlight for each loop's check, update and body
- `summary?`: `{ outer?: string, inner?: string, total?: string, source?: "notes" | "extra", page?: number }`:
  answers written into the notes' "# Outer loop: / # Inner loop: / # Total:" slots on the last frame.
  `source: "notes"` (with `page`) = the mentor's own answers, shown in the notes' style; default
  `"extra"` = our answers, in the guide style (and hidden until `predict` is answered, if the step has one)
- Picture: a value track for each loop variable (the values it takes, as chips, with the current one
  ringed), an iteration counter per loop, and for `*2` / `/2` a bar whose length is value ÷ N so you
  see it doubling or halving. Nested loops fill a table like the notes' "i | …" table: one row per
  outer value, listing the inner variable's values and the count.
- Infinite loops: if an update leaves the variable unchanged while the condition is still true, play
  3 more identical frames, then stop with a red "∞ infinite loop" stamp.
- **Frames = code events** (one event per frame, so the highlighted line, the Variables panel and
  the narration always describe the same moment):
  - `init`: the loop variable gets its start value (highlight: the loop's `check` line, or the line
    before the loop for a `while` / `declaredOutside` variable)
  - `check-true` / `check-false`: the condition is tested (highlight `check`; Variables shows the
    tested expression with "tested now")
  - `body`: the body runs (highlight `body`; for nested loops, the inner loop runs as its own events
    inside this)
  - `update`: the variable changes (highlight `update`; old value struck through)
  - `end`: after the last loop (highlight `end`, if given)
  Without `codeSync`, the same events are used; only the code highlight is missing.
- Nested loops: the outer loop's events as above; the inner loop is shown as one combined `inner`
  frame per outer iteration ("j runs 1, 2, 3 → 3 iterations", highlighting the inner loop's lines
  from check to body), unless the step is in "Step by step" mode with `n` ≤ 4, where the inner events
  are shown one by one.
- `compress`: after the first 3 iterations, one "gap" frame stands for the skipped ones; the last 2
  iterations and the stop are shown in full.
- Narration templates (`{upd}` = "i++" / "i--" / "i = i * 2" / "i = i / 2"):
  - init: "{var} starts at **{start}**." (`start` from N: "{var} = N = **{n}**.")
  - check-true: "Check: is {var} {cond} {bound}? {val} {cond} {b} → **yes**, so we run the body."
  - body: "Body runs: {label}." (+ " That is iteration **{k}**.") (no label: "The body runs: iteration **{k}**.")
  - update: "{upd} → {var} goes from {old} to **{new}**."
  - check-false: "Check: is {var} {cond} {bound}? {val} {cond} {b} → **no**, the loop stops. It ran **{k}** times."
  - gap: "… the same check → body → update happens for {k} more values of {var} …"
  - infinite: "{upd} → {var} is still **{val}**. It never changes, so {var} {cond} {bound} stays true forever. **Infinite loop**."
  - next top-level loop: "The first loop is done after {k} iterations. Now the next loop starts."
  - nested inner (combined): "Inside, for {ovar} = **{o}**: {ivar} runs {list} → **{m}** iterations."
  - nested inner runs 0 times: "Inside, for {ovar} = **{o}**: {ivar} is already {v} (it was never reset), so the inner loop runs **0** times."
  - summary: "Outer loop: **{outer}**. Inner loop: **{innerTotal}** in total. Together: **{total}** iterations." (with the sample N; the formula is in `summary`)

### Sync rule for every diagram with `codeSync`

A unit test builds every frame of every diagram that has `codeSync` (in all lessons) and checks:
1. the highlighted line is the line for that frame's event (`check` for checks, `body` for bodies,
   `update` for updates, `return`/`end` at the end);
2. the Variables panel shows the values **at that moment** (after an update, the new value; during a
   check, the values being tested, and the tested expression matches the narration's numbers);
3. the numbers in the narration equal the numbers in the Variables panel.
A frame that combines two events (e.g. check and update) fails the test.

### `code-run` (animated, computed by the playground interpreter)
Runs the step's code with the **playground interpreter** (docs/PLAYGROUND.md) and animates the real
execution. Use it whenever `loop-run` can't express the code (conditions on other variables,
`pow`, arrays…). Needs the interpreter (Part 7).
- `args`: `{ [param]: value }` sample inputs (e.g. `{ "N": 10 }`). Array parameters take JSON arrays
  (`{ "arr": [7, 3, 9, 1, 5], "N": 5, "k": 7 }`; needs interpreter v2-arrays, docs/PLAYGROUND.md).
- `scenarios?`: `{ label: string, args: { [param]: value }, say?: string }[]`: instead of `args`
  (use exactly one of the two): tabs such as "Best case" / "Worst case". Each tab runs the code with
  its own args and plays its own frames; the last frame's narration adds `say` and the loop count
  ("The loop ran **1** time."). Tab choice is not remembered.
- `runAs?`: string: a **runnable version** of the code, used instead of `step.code` when the notes'
  code is not valid C++ as written (e.g. `2^N` meaning a power, an undeclared `k`). Shown in a
  collapsible "Runnable version" panel with the changed parts highlighted and `runAsNote`
  explaining each change. The notes' code itself is always shown unchanged.
- `runAsNote?`: string
- `view`: `"iterations"` (default) or `"trace"`
  - `iterations`: frames = one per outer-loop iteration: the notes-style table "i | inner values |
    count" fills row by row, with counters for Outer loop / Inner loop / Total
  - `trace`: frames = the interpreter's trace events (as in the playground's Step through), with line
    highlight, Variables panel and generated narration; long runs compress like `loop-run`
  - The trace's scene (UI v2.5, PROMPTS-PART30.md) is **never empty**: a 1D array or a vector of
    numbers is drawn as the **array-pointers** scene; a 2D array as the trace board's grid; plain
    variables as one paper tile each; nothing in scope yet as one tile saying so.
  - **array-pointers**: one row of 3D paper tiles (value on top, index under; up to 40 cells, then
    "…" and the last 3) or, with the scene's Cells | Bars switch, bars of those heights (Bars first
    when the array is called `height` / `heights` / `h` or the code compares two of its elements).
    Every int variable used as an index of it (`height[left]`) is a labelled pointer above its cell
    (first in --ink, then green, then orange); the cell read now is outlined blue, a written cell
    green. When two pointers walk toward each other over the run, the cells between them are shaded
    (still to check) and the ones outside faded. KEY: "cell = one element · ↓ left / ↓ right = the
    indexes · shaded = still to check". Narration for a compare on array cells: "left = 1,
    right = 9: height[1] = 2 < height[9] = 6, so the left side moves." (src/playground/narrateArrays.ts)
- `summary?`: `{ outer?: string, inner?: string, total?: string, source: "notes" | "extra", page?: number }`:
  shown on the last frame in the notes' "# Outer loop / # Inner loop / # Total" slots; with
  `source: "extra"` it is hidden until the step's `predict` is answered
- `infinite?`: boolean: the code is expected to loop forever with these args; the diagram stops after
  a few identical rounds with the ∞ stamp (the interpreter's runaway detection must agree)
- If the interpreter reports an error for the code (e.g. a variable out of scope), show the error
  inline exactly as the playground does, explain it in the narration, and run `runAs` if given.
- Narration: from the playground's trace templates (`trace`) or, for `iterations`:
  "{ovar} = **{o}**: the inner loop runs **{m}** times ({first values}…)." and the summary line.

### `algo-race` (interactive, own controls; for `extraOnly` steps)
Two codes counting the factors of N side by side.
- `defaultN`: number
- `animateUpTo`: number: for N ≤ this, run both as live `factor-scan`-style strips (brute and pairs)
  in step, showing iterations and c for each; the pairs one finishes first
- `maxExponent`: number: the reader can also pick N = 10^k for k up to this; then show numbers only:
  iterations (N vs √N) and time at 10^8 iterations/sec, using the same log bars as `time-compare`
- Input: a number field (1 … `animateUpTo`) and a "10^k" slider. Both answers must agree (same c).

### Math expressions (`expr`, used by `growth-chart`, `order-ladder`, `term-share`)
A tiny formula language, parsed by our own parser in `src/lib/mathExpr.ts` (never `eval`):
`N`, numbers (`1000`, `1e5`, `0.5`), `+ - * /`, `^` (power), parentheses, and the functions
`log2()`, `log10()`, `sqrt()`, `fact()` (factorial). Examples: `100*log2(N)`, `N^2/10`, `fact(N)`.
- `evaluate(expr, N)` returns a number (double).
- `evaluateExact(expr, N)` returns a BigInt when the result is a whole number built only from whole
  numbers, `*`, `+`, `^` and `fact` (so 2^64, 64! and 64^64 are exact); otherwise `null`.
- `pretty(expr)` gives display text: `100*log2(N)` → "100 log₂N", `N^2/10` → "N²/10".
- Number display (shared helper): whole numbers with thousands separators up to 15 digits
  ("18,446,744,073,709,551,616" is 20 digits, so → "≈ 1.84 × 10¹⁹"); bigger → "≈ 1.27 × 10⁸⁹";
  decimals: 1 place ("664.4"), or none if within 0.001 of a whole number.

### `growth-chart` (animated, computed)
Iteration counts plotted against N, like the graph on page 2 of Class 5. Computed from the formulas.
- `functions`: `{ label: string, expr: string, color?: "green" | "red" | "blue" | "purple" }[]` (2 or 3)
- `variants?`: `{ name: string, functions: Function[], note?: string }[]`: tabs above the chart; each
  tab is a different set of functions (`note` is shown under the chart). Use either
  `functions` or `variants`, not both. Switching tab restarts the animation.
- `xMin?`: number (default 1), `xMax`: number, `scale?`: `"linear"` (default) | `"log"` (both axes
  log₁₀; needed when values span powers of 10, e.g. 10⁴N vs N²/10)
- `crossover?`: boolean (default true): find where two curves cross between xMin and xMax (sample
  4,000 points evenly on the axis's scale, then bisect each sign change). Mark each crossing with a dot,
  a dashed vertical line and "N ≈ 3,550" (nearest whole number when > 10, else 2 decimals).
- `regions?`: boolean: shade each side of the crossing and label it "{lower label} faster".
- `probes?`: number[]: values of N to inspect, one frame each: a vertical line, a dot on each curve
  with its value, and the lower one ringed in green.
- `interactive?`: boolean: after the animation, an N slider (on the chart's scale) shows the values
  live, ("Try it").
- Axes: N on x; "iterations" on y; y range = 0 (or the smallest value on log scale) to the largest
  value of any curve in range, rounded up to a nice number. Curves are drawn as SVG paths from 400
  samples. Colors follow the notes when given (DSort green, NSort red).
- Frames: one per curve (it draws left → right), then one per crossing, one per probe, then regions.
- Narration (computed):
  - curve: "The {color} line is **{label}**: {pretty(expr)} iterations."
  - crossing: "They cross at **N ≈ {x}**: there both do about {y} iterations."
  - no crossing: "No crossing between N = {xMin} and {xMax}: **{label}** is always lower."
  - probe: "At N = **{n}**: {A} = {va}, {B} = {vb} → **{winner}** does fewer iterations." When the two
    are within 0.5% of each other: "… → **about the same**."
  - regions: "Left of {x}: **{A}** is faster. Right of {x}: **{B}** is faster."
- Validation: every `expr` parses; `xMax > xMin`; `xMin > 0` with log scale; probes in range.
- Test: Class 5 "graph" step: crossing 3,550 (log10 tab) and 13,747 (log2 tab, nearest whole number
  of 13,746.8); "issue1-con": exactly 100,000; "issue2": 1.29.

### `order-ladder` (animated, computed)
The "Higher Order Terms" list: each term's value at one N, as bars on a log scale.
- `terms`: `{ label: string, expr: string }[]` in the claimed order, slowest-growing first
- `n`: number: the sample N (the notes use 64)
- `expand?`: `{ term: number (index), text: string }[]`: small line under that term
  ("2 × 2 × … × 2 (64 times)")
- `interactive?`: boolean: an N slider (1 … 100). If at that N a term's value is
  **less than** the one before it, mark the pair in red: "out of order at N = {n}".
- Each row: label, value at N (exact via `evaluateExact` when possible, else 2 decimals; large values
  as "≈ 1.27 × 10⁸⁹ (90 digits)"), and a bar whose length ∝ log₁₀(value + 1), with a "log scale" note.
- Frames: one per term (row appears, bar grows), then a final frame with the whole chain
  "6 < 8 < 64 < …".
- Narration: first: "{label} at N = {n} is **{value}**." Next: "{label} = **{value}**: bigger than
  {prev label} ({prev value})." (if not bigger: "… is **not** bigger than {prev}: the order holds only
  for larger N.") Final: "Slowest to fastest: {label₁} < {label₂} < …"
- Test: Class 5 at N = 64: 6, 8, 64, 384, 512, 4,096, 262,144, 2^64 exact, 64! (90 digits), 64^64
  (116 digits); no red marks. N = 9: N³ (729) > 2^N (512) is marked.

### `term-share` (animated, computed)
How much of the total each term is, for growing N (Class 5, page 4).
- `terms`: `{ label: string, expr: string }[]`: first = highest order term
- `ns`: number[]: the sizes, one frame each
- `interactive?`: boolean: an N slider over 10¹ … 10⁹ (powers of 10 and the steps between) in the
  guide style
- Each frame: a 100% stacked bar, one segment per term, labelled with value and share (1 decimal; for
  shares under 1%, 2 significant digits: "0.0999%").
- Narration: "At N = **{n}**: {label₁} = {v₁}, {label₂} = {v₂}, total {t}. {label₂} is **{p}%** of the
  total." Last frame adds: "As N grows, {lower labels} shrink toward 0%."
- Test: N² + 10N gives 50%, 9.09%, 0.0999% at N = 10, 100, 10⁴.

### `space-tally` (animated, computed)
Memory of a function, variable by variable, like the Class 6 space pages (red = input / output,
blue = auxiliary). Computed from byte formulas (math expressions), so totals are always right.
- `n`: sample N (to show real byte counts next to the formulas)
- `items`: `{ line: number, decl: string, bytes: string (expr, e.g. "4", "4*N", "8*N^2"),
  kind: "input" | "output" | "aux", say?: string }[]`: in order. `line` = the line of `step.code`
  to highlight (1-based; parameters are on line 1).
- `aux`: `{ expr: string, text: string, bigO: string }`: the auxiliary total as in the notes
  ("56 + 4N B", "O(N)")
- `total?`: `{ expr, text, bigO }`: total space (input + output + aux), when the notes give it
- Picture: one row per item: the declaration, a strip of memory cells (1 cell = 4 B, so a long is 2
  cells; arrays show up to 40 cells then "… = {bytes} B at N = {n}"), coloured red (input/output,
  output also gets an "output" tag) or blue (aux). On the right a running auxiliary total. Final
  frames: the total formula with its highest order term circled (like the notes), then the Big O.
- Frames: one per item (highlighting `line` in the code panel; Variables panel not used), then
  `aux`, then `total` if present.
- Narration (computed; `{b}` = pretty(bytes), `{v}` = value at N):
  - input: "`{decl}` is the **input**: {b} B. Not counted in auxiliary space."
  - output: "`{decl}` is the **output** (it is returned): {b} B. Not auxiliary."
  - aux, fixed: "`{decl}` → **{b} B** of extra space." (+ " (int = 4 B, long = 8 B)" on the first one)
  - aux, grows with N: "`{decl}` → **{b} B** (with N = {n}: {v} B). It grows with N."
  - aux total: "Auxiliary space = **{aux.text}**. Keep the highest order term, drop constants →
    **{aux.bigO}**."
  - total: "Total space = input + output + extra = **{total.text}** → {total.bigO}."
- Validation: every `bytes` and total `expr` parses; the aux items' bytes add up to `aux.expr`, and
  all items to `total.expr`, for N = 1 … 30 (so the notes' arithmetic is checked); every `line` is
  within `step.code`.
- Test: Class 6: 16 B; 56 + 4N; 8N² + 4N + 16; maxarr aux 4 B, total 4N + 12.

### `tle-check` (animated + interactive, computed)
"Will it TLE?": iterations of several complexities at one N, against the notes' rule (10⁸
iterations per second, 1 second limit).
- `n`: number; `exprs`: `{ label: string, expr: string }[]`
- `interactive?`: boolean: an N picker (10¹ … 10¹⁸, powers of 10)
- Each row: label, iterations at N, time (iterations / 10⁸ s, shown as "0.001 sec", "1.7 min",
  "317 years"), and a verdict chip: **works** (< 5×10⁷, green), **might fail or pass** (5×10⁷ …
  10⁸, orange), **TLE** (> 10⁸, red). Same rule as the `machine` scene (docs/LEARN_MODE.md), so
  a verdict never differs between the two. The notes’ words are used for the verdicts.
- Frames: one per row. Narration: "{label} with N = {n}: about **{iterations}** iterations ≈ {time}
  → **{verdict}**."
- Test: N = 10⁵: O(N) works, O(N log N) works (1.66×10⁶), O(N√N) works (3.16×10⁷), O(N²) TLE (10¹⁰).

### `io-box` (static)
The Input → [algorithm] → Output picture.
- `left`: string, `right`: string, `middle`: string[] (lines inside the box), `title?`: string (first
  line of the box, in the notes' purple)
- Arrows drawn left → box → right; middle lines in green, like the notes. No frames, no narration.

## Practice

| Field | Type |
|---|---|
| `label` | string (legacy metadata) |
| `note` | string (legacy metadata) |
| `questions` | `{ level: "easy" \| "medium" \| "hard" \| "thinking", q: string, answer: string }[]` |
| `problems?` | `{ name: string, url: string, type: "classwork" \| "homework", difficulty: "easy" \| "medium" \| "hard", platform: "gfg" \| "leetcode" \| "interviewbit" \| "hackerrank" }[]` (Part 31) |

Answers are hidden behind a "Show answer" button. `problems` are real problems to solve on a judge
site: shown as links (opening in a new tab) with a CW (classwork, blue) or HW (homework, purple)
badge, the platform and the difficulty. `url` must be `https://`.

## Validation rules (enforced by `npm run check:lessons`)

The app merges section `goal` and `glossary` from `src/data/lesson-context.json`, and step
`nRole` and `nRange` from `src/data/n-audit.json`. Inline values override the corresponding
data entry. Agenda sections are exempt from context checks.

- Matches the shapes above; unknown fields are an error (so typos are caught).
- `id` equals the file name; step ids and section ids are unique within a lesson.
- Every `interaction.revealAnswerAtStep` / `pollStep` refers to an existing step id.
- `factor-columns`: if `highlight` is set, it appears in every column's `factors`.
- Index fields (`active`, `highlightItem`, `highlightRange`, `pairs`, `arrow`, `crossOut.column`)
  are inside their array bounds.
- `source.page` is between 1 and `lesson.source.pages`.
- `intro` (if set) is one sentence, at most 160 characters.
- `complexity` and `problem` only on steps that have `code`; `source: "notes"` targets must have `page`.
- `card-sort`: `reasons` (if set) has the same length as `order`.
- No silent frames: `derivation` lines, `trace-table` rows, `time-compare` rows, `grouping` groups
  (unless `startGrouped`) and legend rows all have `say`; `stack` frames have `caption`;
  `trace-table` has `fixSay` / `footerSay` when it has `fix` / `footer`.
- `narration` (if set) has exactly one string per frame.
- `predict.correct` is a valid option index; a step with `answer` must have a `predict` interaction.
- `code-run` needs `step.code`; `args` names are parameters of the code's entry function.
- `number-line` `script` keys refer to existing items / pairs / band / arrow / verdict / bracket.
- `env-compare`: every row has one cell per column, and a `say`.
- `power-ladder`: `base` ≥ 2, `target` > 1, and at most 40 frames.
- `pair-sum`: `n` is "N" or an integer ≥ 7 (so the ends and the middle do not overlap).
- `loop-run`: every `start`/`bound` name is N, M or an enclosing loop's variable; `m` is set if M is
  used; `codeSync` needs `step.code` and its lines must exist; a simulated loop (with the sample N)
  runs at most 1,000 iterations unless it is detected as infinite.
- `notes` is empty if and only if `extraOnly` is true.
- `growth-chart`: exactly one of `functions` / `variants`; 2–3 functions each; every `expr` parses;
  `xMax > xMin`; `xMin > 0` when `scale` is "log"; every probe is within [xMin, xMax].
- `order-ladder`: at least 2 terms; every `expr` parses; `expand[].term` is a valid index.
- `term-share`: at least 2 terms; `ns` not empty; every `expr` parses.
- `code-run`: exactly one of `args` / `scenarios`; every scenario's args are parameters of the entry
  function.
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

## Whole programs, input, expected results and call-stack boxes (Class 6.5)

Class 6.5 is the first lesson in **C** (`source.language: "c"`) and the first whose code is often a
whole program with `main`, `scanf` and several functions. New optional fields:

### Lesson `conventions.companion?`
Text only (ignored by the app): names a code file the mentor used in class.

### `code-run`, new optional fields
| Field | Type | Meaning |
|---|---|---|
| `entry?` | string | Function to run. `"main"` runs the whole program (no `args`/`scenarios` needed: main has no parameters). Default: the first non-main function, as before |
| `stdin?` | string | Text for the program's Input box (`scanf`), e.g. `"5 2"` |
| `callStack?` | `"boxes"` | Show the call stack as the notes draw it: one box per call, labelled with the function name (`main`, `sum`…), newest on top, each listing its own variables (`a = 100  b = 200`). A box appears on the call frame and disappears on the return frame. Two functions' variables with the same name are in different boxes, never merged |
| `expectOutput?` | string | Exact text the run must print (with `\n`). `check:lessons` runs the interpreter and fails if the output differs. When `runAs` is set, the expectation is for `runAs` |
| `expectError?` | `{ line: number, text: string }` | The **step's code** (not `runAs`) must stop with an error on this line (line numbers of `step.code`) whose message contains `text` (compile errors use gcc's words). The diagram shows the error first (narration: "Line 16: …"), then, if `runAs` is set, runs `runAs` |
| `outputBefore?` | string | With `expectError` for a **runtime** error: what is printed before the stop |
| `expectWarning?` | `{ line, text }` | The run shows this warning (e.g. int overflow, "'return' with a value, in function returning void") on this line of `step.code`, and still runs |
| `expectReturn?` | number \| boolean | The entry function's return value for `args` |

Rule for the three expectations: `check:lessons` runs them all (with the C front end for C lessons),
so a lesson can never claim an output the interpreter does not produce. Every value in the Class 6.5
lesson was produced by gcc 13 (C11) first.

`runAs` in C lessons is also used when the notes' screenshot hides the `#include` lines (the online
editor shows only the code below them): the runnable copy adds `#include <stdio.h>` /
`<stdbool.h>`; `runAsNote` says so. Line numbers in `expect*` always refer to `step.code`, so the
app maps `runAs` lines back (added header lines are not counted).

### `problem`, new optional fields
- `stdin?`, `expectOutput?`: for whole programs (`main`): the Input box text and the exact output.
- `tests[].expectOutput?`: for void functions that print: the exact printed text for those args.

### Validation (added)
- `entry: "main"` needs `step.code` (or `runAs`) to contain `main`; then `args`/`scenarios` must be
  absent.
- `expectError` and `expectOutput` together only when `runAs` is set (error for the notes' code,
  output for the runnable copy) or with `outputBefore`.
- `callStack` only with `view: "trace"`.
- `classNumber` may be a decimal (3.5, 6.5); the id is `class-06-5` (dot → dash).

## Learn mode (Part 20)

Concept scenes, the dialog bubble, checkpoints and theory pages are specified in
**docs/LEARN_MODE.md**. Lesson files do not change: the learn layer lives in
`src/learn/<lessonId>.json` and `src/concepts/<id>.md`. The `<Bubble>` replaces the narration box
for every animated type in this file (anchors listed in LEARN_MODE.md).
