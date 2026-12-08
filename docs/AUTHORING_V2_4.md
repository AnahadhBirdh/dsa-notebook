# Writing a lesson for v2.4 (every new class from Class 7 on)

These rules apply to every new lesson file (and to the Phase 98 clean-up of Classes 0–6.5). The
validator (`check:lessons` plus the content check) enforces the ones marked **[checked]**.

## The notes
- `notes` = the mentor's lines, one string per line, word for word (lightly cleaned only). Never
  shortened, merged or reworded. **[checked: present unless extraOnly]**
- App comments about the notes (blank pages, unclear marks) go in `source.note` or in `reviewFlag`,
  not in `notes`. Phase 98 moves the existing "(The i-table … are left blank in the notes.)" lines
  to `source.note`.

## Added explanations

The `extra` array is shown together with the notes in Explanation.
- `intro`: one sentence of at most **120 characters** that says what this step is about. **[checked]**
- `answer[]`: one idea per item, at most **220 characters**. Each item starts with a short lead
  (under 40 characters) ending in `:` or `→`, e.g. `"Outer loop: i goes from N/2 to N, about N/2
  values."` Include one item with the worked numbers (`"Check with N = 16: …"`); it becomes the
  green Check box. **[checked: length, lead]**
- `extra[]`: either strings or `{ "text": "…", "kind": "picture" | "remember" | "watch" | "cpp" |
  "extra" }`. Each item at most **220 characters**. Use `picture` for an image to imagine,
  `remember` for a rule to keep, `watch` for a common mistake, and `cpp` for a C/C++ detail.
  **[checked: length, kind value]**
- Maths is written as plain text with `^`, `_`, `√`, `log₂`, `×`, `→`. MathText renders it, so
  never write HTML.

## Exercises and homework
- Every exercise or homework step has a `predict` interaction (Guess first) with 3–4 options, and
  an `answer`. **[checked: answer needs predict]**
- Options are short (at most 60 characters) and written with plain maths text.

## Diagrams
- Pick the diagram type from the table in `docs/UI_V2_4_ALL.md` §2, so every step gets a big scene.
- Every animated diagram must have a narration (computed or `say`) for every frame. **[checked]**
- Optional `key: string[]` on any diagram (1–3 lines) overrides the default "How to read it" text.
  **[checked: at most 3 lines, 60 characters each]**
- Two-level loops: use `loop-run` with `body` or `code-run` with `view: "iterations"`, so they get
  the `nested-rows` scene. Add a golden test (outer / inner / total) for each one.
- Every number shown (iterations, outputs, bytes) comes from the simulator or interpreter, or is
  checked with gcc/g++, never typed in by hand.

## Before a new class is added
`npm test` must pass: check:lessons, the content check, check:overflow, check:v24 (all ✓ for the
new class) and the golden tests.
