# Build plan, part 16: shared core for many languages + C

Do this after Part 15 (the analyzer fix): all languages share that analyzer.

Unzip this kit into `dsa-notebook`:
- `docs/LANGUAGES.md`: the spec (shared IR, exact language rules, C front end, Input box, language
  picker, tests)
- `tests/complexity-golden-c.json`: the 35 golden v2 programs in C, each checked with gcc against
  the C++ original
- `tests/c-semantics.json`: exact gcc behaviour (negative division, overflow, printf formats, XOR
  precedence, scanf, and the Class 6.5 notes file: its rule-7 compile error and its output)
- `tests/practice-c.json`: C starter + reference for the 10 practice code questions (gcc-checked)
- `ROADMAP.md`: updated with the language plan
- `PROMPTS-PART16.md` (this file)

Commit: `git add -A && git commit -m "Spec: languages + C"`

---

## Phase 57: move C++ onto the shared IR (no visible change)

```
Read docs/LANGUAGES.md "Architecture" and "The language rules". Refactor: src/lang/ir.ts (the IR
with source positions and per-operator semantics), src/lang/cpp/ (parser + rules → IR), and make
the interpreter, trace, analyzer, Explain my code and the Practice judge work only on the IR.
This must change NOTHING for users: every existing suite (lessons check, interpreter tests,
complexity-golden.json, complexity-golden-v2.json, explain-fixtures.json, practice tests, e2e)
must pass exactly as before. Show me all summary lines.
```
Note: tests/complexity-golden-v2.json now has 37 cases (not 35). All 37 must still pass after the
refactor.
---

## Phase 58: the C front end and the Input box

```
Read docs/LANGUAGES.md "C front end" and "Input (stdin) box". Build src/lang/c/ (parser + rules →
IR), printf/scanf formatting exactly like gcc, the C-specific errors (cout/cin/references/bool
without stdbool/vector), the void rule message from Class 6.5, and the Input box (also enabling
cin >> in C++).
Tests: tests/c-semantics.json must match gcc's output exactly, character for character (and the
compile error case must give the error on line 92 with our message). tests/complexity-golden-c.json
must give the same focus/size/time/aux as the C++ cases, and each program's output on its sample
input must equal sampleOutput.
Run build, lint, test.
```

---

## Phase 59: language picker everywhere

```
Read docs/LANGUAGES.md "Choosing the language". Add the picker (C++ · C · Python (coming soon) ·
Java (coming soon)) to the Playground, Explain my code and Practice code questions, remembered in
dsa-notebook:lang:v1, with paste auto-detect ("Looks like C: switch?"). Lessons open "Try it" in
the lesson's source.language. Practice: load tests/practice-c.json as the C starter/reference; the
judge accepts each C reference and rejects each C starter.
E2E: paste the Class 6.5 C file into the playground → it detects C, shows the rule-7 error at line
92; fix that line → output 24, 120, 720, sum = 30, max 20, max = 50; open Explain my code on it.
Run build, lint, test. Commit, push.
```

**Check yourself**
- Playground → C → paste the binary search program written with printf: O(log N), aux O(1), same as
  in C++.
- `printf("%d %d", -7/2, -7%2)` → `-3 -1`.
- Practice c01-q6 in C: the reference is Accepted; a loop to N gets TLE, as in C++.
- Paste C++ code while C is selected: "Looks like C++: switch?".

Python and Java come next as their own kits (Python runs real Python in the browser; Java gets its
own parser). Each will have the same measured answer key in that language.
