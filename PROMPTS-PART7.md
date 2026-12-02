# Build plan, part 7: correct code sync, the playground, and "ask about this code"

Unzip this kit into `dsa-notebook`, replacing:
- `docs/LESSON_FORMAT.md`: loop-run now uses **one frame per code event**, plus the new "Sync rule"
- `docs/AI_ASSISTANT.md`: adds "Ask about a selection, my code, or an error"
- `docs/PLAYGROUND.md`: new: the code playground spec
- `CLAUDE.md`: adds the playground rules
- `PROMPTS-PART7.md` (this file)

Commit: `git add -A && git commit -m "Spec: code sync fix, playground, ask about code"`

---

## Phase 26: fix the code highlight sync

```
Bug: in loop-run code steps, the highlighted line, the Variables panel and the narration describe
different moments. Example: Class 3 step 23 (for(int i=1; i<N; i=i*2), N = 10) highlights line 3
(print) while Variables shows "i: 8 → 16" and "i < N: 8 < 10 tested now".
Read the updated loop-run section and the new "Sync rule for every diagram with codeSync" in
docs/LESSON_FORMAT.md. Then:
1. Rebuild loop-run frames as one code event per frame (init, check-true / check-false, body, update,
   gap, end; nested inner as described), with the new narration templates.
2. Check factor-scan's codeSync against the same rule and fix it if it combines events.
3. Add the sync unit test from the spec: for every frame of every diagram with codeSync in all
   lessons, the highlighted line matches the event, the Variables show the values at that moment,
   and the narration's numbers equal the Variables' numbers. Make it pass.
Run build, lint, test, check:lessons. Then tell me the frames (line, variables, narration) for
Class 3 step 23, so I can check them.
```

**Check yourself:** Class 3, step 23. Press ▶| repeatedly: for-line + "1 < 10 → yes" → print line →
for-line "i goes from 1 to 2" → … → for-line "16 < 10 → no, the loop stops. It ran 4 times."
At every press, the green line, the Variables panel and the narration agree.

---

## Phase 27: the interpreter

```
Read docs/PLAYGROUND.md. Build the interpreter (no UI yet) in src/playground/:
lexer, parser (with line/column errors in plain words), and an evaluator for exactly the supported
C++ subset: 32-bit int with wrap-around and an overflow warning, long long with BigInt, C++
integer division and remainder, print(...) and cout, functions and recursion (depth 2,000), and the
10,000,000-iteration runaway stop that names the busiest loop's line. Unsupported features give
"Not supported in the playground yet: …".
It must record: output, return value, per-loop iteration counts (by line, with per-outer-value
counts for nested loops), total work (loop-body executions + calls), and, when asked, a trace of
events (line, kind, variables snapshot, tested expression and its values, output) for the
step-through mode, capped at 2,000 events.
Add the complexity estimator exactly as specified.
Tests: every test listed in "Tests for the interpreter" and "Estimated time complexity"
(including running every code block in src/lessons/*.json). Run test and explain how the parser
turns `for(int i=1; i<N; i=i*2)` into something the evaluator can run.
```

**Check yourself:** `npm test` passes, including countfactor → O(N), countFactorsOpt → O(√N),
halving → O(log N), nested → O(N²).

---

## Phase 28: the playground UI

```
Build the playground UI from docs/PLAYGROUND.md: the "✏️ Try it: edit & run" button under every
code panel (opens an editable copy; "Reset to the notes' code"), the #/playground page and header
link, a code editor (CodeMirror 6 with C++ highlighting, good on phones), the function dropdown and
parameter inputs, Run in a Web Worker with the 3-second timeout, the Output / Iterations / Complexity
/ Trace tabs, the complexity table + chart + verdict + predicted times, step-through with line
highlighting, the shared Variables panel and generated narration, per-step drafts in localStorage,
and the label "Playground: your own experiments, not part of the notes". Run build, lint, test.
```

**Check yourself**
- Class 1, step 11 → Try it → change `i<=N` to `i*i<=N` → Run with N = 36 → the count changes; Estimate complexity says ≈ O(√N).
- Class 3, step 22 (`i=0; i=i*2`) → Run → the "infinite loop" message names line 2; the page doesn't freeze.
- Type `int x = 50000 * 50000;` → overflow warning.
- Remove a `;` → a clear error with the line number.
- Step through Class 3 step 23's code with N = 10: highlight, Variables and narration agree on every step.

---

## Phase 29: ask Satya about selected code, my code, or an error

```
Implement "Ask about a selection, my code, or an error" from docs/AI_ASSISTANT.md: the floating
"Ask Satya AI about this" chip on text selection in code panels and the playground editor
(long-press on phones), the quoted selection in the Ask panel, the "Ask about my code" and "Ask
about this error" buttons in the playground, the request fields and server rules (selection must
match the notes' code for notes-code; student code labelled as not from the notes; context trimmed
around the selection), and the system prompt addition. Same for "Bring your own key".
Tests: a notes-code selection that isn't in the step's code → 400; student code is never put in the
MENTOR'S NOTES section. Run build, lint, test.
```

**Check yourself**
- Class 1, step 20 → select `if(i==N/i){ c=c+1; }` → Ask → the answer explains the perfect-square case.
- In the playground, break the code and press "Ask about this error" → the answer points to the line.

Commit, push, wait for **Ready**, send me the link.
