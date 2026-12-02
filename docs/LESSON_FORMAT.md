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
| `notes` | string[] (at least 1) | **Mentor's content.** One string per line. Render verbatim |
| `extra?` | string[] | **Added content, not in the notes.** Always render inside the labeled Extra box |
| `reviewFlag?` | string | Question for the mentor. Visible only in Review mode |
| `interaction?` | Interaction | See below |
| `code?` | `{ language: string, content: string, source?: string }` | Code block from the notes (later classes) |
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
