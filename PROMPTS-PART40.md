# PART 40 — Beginner flow: play with N, every step makes sense, a clear path

Why: the mentor found the app hard to follow. Three problems:
1. N looks important but you can't change it, and some codes take N without using it
   (Class 4 step 2: `fun(int N)` with `i<=4`, `j<=3`, yet the Variables panel shows N = 4).
2. Steps lose context (Class 8 step 15: "examples" of what? what is N, round, sum?).
3. No path through the app: many features, nothing says what each does or what to do next.

Rules (unchanged):
- Do NOT redesign the UI or change the animations. Only ADD what is listed.
- The mentor's notes and code stay word for word, and the added explanations sit right next to
  them as ONE explanation. No "Extra" labels, badges or tags anywhere (Phase 138 removes the
  existing ones).
- Every number shown comes from the simulator (or is checked with g++ / gcc).
- No new backend for this part. Gemini key stays in .env.local / Vercel only.

Files in this kit (copy into the repo):
- `src/data/n-audit.json` — every lesson step with code or an N-diagram, and what N means
  there: size / number / unused / value / arraysize / stdin / none, plus a safe range.
- `src/data/lesson-context.json` — for every section of Classes 0–8: a one-line goal
  (problem or concept) and the meaning of each variable.

Paste one phase at a time (138 → 143). Commit after each phase.

---

## Phase 138 — One explanation: remove every "Extra" label

```
The mentor's notes and the app's explanations should read as ONE explanation. Remove every
"Extra" / "not from the notes" label from the UI. Do not delete any content.

1. Lesson right panel: today it shows "FROM THE NOTES" and then "WHY · EXTRA". Merge them
   into one section titled "Explanation": the notes lines first (same handwriting-style box as
   now, with the page chip), then the explanation lines straight after, same list, no label,
   no different colour. Steps that only have explanation lines (extraOnly) show just the list.
2. Complexity box: drop "Extra — not from class notes" and any source badge. Show the value
   and its basis sentence only. (Fixes the old Class 8 cd-code validator question too: the
   validator must no longer require "notes" vs "extra" to match a notes page for display.)
3. Practice block at the end of a lesson: label "Practice", not "Extra".
4. Diagram frames marked extra / filledByExtra, Answer / "Show answer" blocks, Try-it steps:
   remove every Extra badge or caption; keep the content. KEEP the "Runnable version" tab and
   its one-line note (e.g. "^ is XOR in C++, so this copy uses pow(2,N)"): that explains why the
   code that runs differs from the notes, it is not an Extra label.
5. Home, Theory, Playground ("Your own experiments · not from the notes" banner → remove),
   Ask Satya Sir answers, review mode, tooltips: search the whole src/ for "Extra", "extra:"
   rendering, "not from the notes", "Not in the notes" and remove the visible labels.
6. Keep the data fields (notes / extra arrays, source fields) in the lesson JSON as they are;
   only the display changes. Update LESSON_FORMAT / AUTHORING docs: "extra" now means
   "explanation shown together with the notes", not a labelled section.
7. Snapshot tests: update the ones that expected the Extra label; add one that fails if the
   rendered app contains the visible text "Extra" outside code.
Show me a before/after screenshot of class-08 step 15 and class-04 step 2.
```

---

## Phase 139 — Data + checks

```
1. Copy src/data/n-audit.json and src/data/lesson-context.json into the repo.
2. Extend the lesson schema (types + validator used by check:lessons):
   - section.goal = { kind: "problem"|"concept"|"about", text, page? }
   - section.glossary = [{ term, meaning }]
   - step.nRole (optional, overrides the audit) and step.nRange [min, max]
   Load goal/glossary from lesson-context.json and nRole/range from n-audit.json at build time
   (do NOT edit the lesson JSON files of the mentor's content for this).
3. check:lessons must FAIL if:
   - a non-agenda section has no goal,
   - a step whose code or diagram uses a variable has no glossary entry for it in its section
     (scan code identifiers that are single letters or listed in the diagram: N, M, i, j, k, c,
     d, r, s, l, f, arr/ar),
   - a step with code taking N has no nRole.
   Print a table of what is missing. Run it now: Classes 0–8 should pass with the kit files.
4. Unit test: n-audit roles match the code. For each "unused" step, run the simulator with two
   different N values: the total iterations must be identical. For each "size"/"number" step,
   they must differ (except the known infinite-loop steps class-03 it-8 and class-03-5 q5).
```

---

## Phase 140 — A. Change N and watch (no new animation, just re-run it)

```
On a lesson step, the existing N card in the Variables panel gets controls depending on nRole:

size / arraysize / stdin:
- − / + buttons and a number field, limited to nRange. Changing N re-runs the SAME diagram
  (loop-run, code-run, factor-scan, factor-pairs, space-tally, pair-sum) with the new N, from the
  start. For arraysize, regenerate the array (random values within the step's constraints;
  keep the notes' array when N equals its original length). For stdin, set the program input.
- Under the bottom counters add a small table "N → iterations" (or "N → bytes" for space steps)
  that gains a row every time the student tries a new N (max 8 rows, newest highlighted).
  Values come from the simulator.
- A "Reset to the notes' N" link.

number (N is the input number itself, e.g. Class 8 6432, Class 1 factors of 36):
- A plain number field (no −/+), limited to nRange. Same re-run. The table shows
  "N → result · iterations" (e.g. 6432 → 4 digits · 4 iterations).

unused / value (code takes N but the work does not depend on it):
- The N card reads "N = 4 · not used by this code" (or "· doesn't change the space").
- Under it, one line generated from the code: "fun receives N, but the loops use fixed
  numbers (4 and 3). Change N and watch: the total stays 16."
- The −/+ still works. When N changes and the total is unchanged, show:
  "N changed, the work didn't → constant time, O(1)."  (space steps: "→ O(1) space")
- IMPORTANT: today the panel shows diagram.n as "N". For loop-run steps, diagram.n is the
  outer loop's example size, not the function's N. Show the function's N only when the code
  actually has a parameter/variable named N; otherwise don't show an N card at all.

none: no controls.

Performance: cap animation frames; above the cap, run without animation and just update the
counters + table. Never freeze the page.

Test by hand and with Playwright:
- class-04 step n1: N = 4 → 16, N = 9 → 16, message about O(1) appears.
- class-04 step n3: N = 3 → 12, N = 5 → 30 (N + N²).
- class-08 count digits: type 1000000000 → 10 digits, 10 iterations.
- class-06 sc-2: N = 10 → 96 B, N = 100 → 456 B.
```

---

## Phase 141 — C. Every step makes sense on its own

```
1. Problem line: on every step, just under the title and above the existing narration bar,
   show the section goal in one line:
   problem → "Problem: Add the digits of N; if the sum is more than one digit, repeat…"
   concept → "Idea: …"
   about   → nothing.
   No tag or badge on it.
2. Variable meanings: the FIRST step of a section that uses a variable shows a one-line strip
   under the problem line: "N = the number we start with · round = one pass adding every digit
   · s = the sum from this round". Later steps of the same section show it collapsed as
   "Variables ⓘ" (tap to open). In the Variables panel, every variable name gets the same ⓘ.
3. Table headers: any trace-table column header that matches a glossary term gets an ⓘ with
   its meaning (e.g. "Round 1 sum").
4. Clearer titles (shown in place of the current title; the original title stays as the
   small grey breadcrumb). Only these for now:
   class-08 std-examples: "Sum till one digit: the notes' four examples"
   class-08 cd-dryrun:    "Count digits: dry run with N = 6432"
   class-08 rev-dryrun:   "Reverse: dry run with N = 6432"
   class-04 n1:           "Nested loops with fixed bounds (N is not used)"
   class-04 n4:           "Nested triangle with a fixed outer loop (N is not used)"
   Then print every step title that starts with "All", "Example", "Dry run", "Code:" or
   "Try it" and has no topic word from its section goal, so I can rename the rest.
5. Narration that says why: for trace-table rows whose `say` is only arrows/numbers
   (e.g. "99993 → 39 → 12 → 3."), generate a sentence from the row cells, e.g.
   "Round 1: 9+9+9+9+3 = 39. Still 2 digits, so go again." Print the list of rewritten rows
   for me to check before committing. Never change notes text.
6. Class 8 step 15 (std-examples) also gets the Phase 140 number field: a 5th row
   "Your N" that fills in from the simulator.
Check 375px width: the problem line wraps, nothing overlaps the Play controls.
```

---

## Phase 142 — B. A clear path through the app

```
1. "Start here" (first visit only, skippable, reopen from a "?" button in the header):
   5 coach-mark popovers pointing at the REAL elements, no new pages:
   a. Lessons: "Each class from the mentor's notes, step by step. Start here."
   b. Play / step controls: "Play the animation, or step one move at a time."
   c. The N card: "Change N and watch how much work the code does."
   d. Practice: "Problems from your batch sheet. Solve them on GFG / LeetCode."
   e. Ask Satya Sir: "Stuck? Ask a question about the step you're on."
   Stored in localStorage "dsa-onboarding-done".
2. ⓘ "What is this?" on every feature that has none today: Map, the side tabs
   (Notebook · Why · Notes · Tips), Variables, Key, Complexity box, Playground, Theory,
   My Notes, Practice tabs. One plain sentence each, written in src/data/help-text.json
   (create it; I will edit the wording). Popover, keyboard accessible, Esc closes.
3. One line "How to use this page" under each page title (Lessons, Practice, Playground,
   Theory, My Notes), also from help-text.json.
4. End of class: when the student presses "Finish Class N", show a card (modal or inline,
   whichever the lesson screen already uses for "done") with three buttons:
   "1. Try this class's code with your own N" → opens Playground with the class's main code
      loaded (existing "Load code from a lesson"),
   "2. Practice problems for Class N" → Practice filtered to that class,
   "3. Next class →".
5. Lessons page: a "Continue where you left off" card at the top (last lesson + step), from
   the existing progress data.
```

---

## Phase 143 — Beginner test, then ship

```
Run this as a brand-new visitor (clear localStorage) with Playwright, screenshot each step,
and show me the screenshots:
1. Open the app → Start-here guide appears; go through it.
2. Lessons → Class 4 → step 2: problem line visible, N card says "not used", change N to 9,
   total stays 16, O(1) message appears.
3. Next step (i up to 10, j up to N): change N 3 → 5, table shows 40 → 60.
4. Class 8 → last step: problem line + variable meanings visible; type N = 777 → rounds shown.
5. Finish Class 8 → "What next" card → Practice opens filtered to Class 8.
Also: build, lint, test, check:lessons, golden suite, 375px + dark mode on every changed
screen. Commit "feat: beginner flow — change N, step context, guided path", push,
wait for Vercel Ready, send me the link.
```
