# Build plan, part 10: Class 3.5 (Homework 1) and Class 4 (nested loops)

Needs Part 7 (the interpreter) for the `code-run` diagram. Part 8 (analyzer) should be done or in
progress, because the golden suite changes here.

Unzip this kit into `dsa-notebook`, replacing files:
- `docs/LESSON_FORMAT.md`: adds the `predict` interaction, the `answer` field, `--` in loop-run,
  `source`/`page` on loop-run summaries, and the new `code-run` diagram
- `tests/complexity-golden.json`: now 64 cases; the "tricky questions" now use the real code from
  Class 4 (homework 1 and 2), plus Class 3.5 / Class 4 cases, including one infinite loop
  (`time: "INFINITE"`)
- `src/lessons/class-03.json`: the nested-loop exercises now cite the answers in the Class 4 notes
  (review flag removed)
- `later/class-03-5.json`, `later/class-04.json`: the two new lessons (move them in Phase 39)
- `PROMPTS-PART10.md` (this file)

Commit: `git add -A && git commit -m "Spec + lessons for Class 3.5 and 4"`

---

## Phase 37: predict-first homework, answers, small loop-run additions

```
Read docs/LESSON_FORMAT.md again: new "predict" interaction, "answer" step field, loop-run update
"--" and summary source/page, and the "code-run" diagram.
1. Update types and schema (check:lessons must pass for the current lessons).
2. predict: before the diagram can play, show the question and the options as big tappable
   cards; after a choice (or "Show answer"), reveal right/wrong with the "why", unhide the step's
   "answer" (Extra style) and the summary, and unlock Play. Remember the choice per step (in the
   user store from Part 9 if it exists, else localStorage). Narration templates as specified.
3. loop-run: support "--" updates (narration "i--") and summary.source: "notes" summaries shown in the
   notes' style with "(notes, page X)", "extra" summaries in the guide style.
4. Golden harness: support time "INFINITE" (pass only if the analyzer reports an infinite loop).
Run build, lint, test, check:lessons; show me the golden summary line.
```

---

## Phase 38: the code-run diagram

```
Build the code-run diagram from docs/LESSON_FORMAT.md using the playground interpreter (in the Web
Worker): run step.code (or runAs when given) with the given args; view "trace" = the playground's
step-through frames (line highlight, Variables, generated narration, compressed long runs); view
"iterations" = the notes-style "i | inner values | count" table filling row by row with Outer / Inner /
Total counters; the infinite option (stop after a few identical rounds with the ∞ stamp; the
interpreter's runaway detection must agree); and interpreter errors shown inline like the playground,
explained in the narration, then running runAs. Show runAs in a collapsible "Runnable version
(Extra)" panel with the changed parts highlighted and runAsNote. The notes' code panel always shows
step.code unchanged. Add samples to #/dev/diagrams. Run build, lint, test.
```

---

## Phase 39: add Class 3.5 and Class 4

1. Move `later/class-03-5.json` and `later/class-04.json` into `src/lessons/` (delete `later/`).
2. Paste:

```
I added src/lessons/class-03-5.json (classNumber 3.5) and class-04.json. Run check:lessons and fix
any problem in the APP (not the lesson files; tell me if you think a lesson file is wrong). Make sure:
the home page lists Classes 0, 1, 2, 3, 3.5, 4 in that order (show 3.5 as "Class 3.5"); every step
renders with no placeholder; homework steps hide their answers until the student guesses or presses
"Show answer"; the "no silent frames" and sync tests cover the new lessons; the golden suite still
has 0 wrong. Run build, lint, test, and check both classes at 375px width.
```

**Check yourself** (open the PDFs next to the app)
- Class 4, steps 2-10: tables and "Outer / Inner / Total" match pages 3-8, marked "(notes, page X)".
- Class 4, step 9 (halving outer): the animation with N = 16 shows inner 31 = 2N − 1.
- Class 3.5, Q5: guess, then Play → i stays 1 → ∞ stamp.
- Class 3.5, Q1: the notes' code is shown as written; the "Runnable version" panel explains `print(i)`.
- Class 4, homework 2: the "Runnable version" explains that `^` is XOR in C++.
- Review mode shows 5 flags: Class 3.5 steps 1-2, Class 4 steps 3, 7, 14.

Commit, push, wait for **Ready**, send me the link.
