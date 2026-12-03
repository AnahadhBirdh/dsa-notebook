# Build plan, part 14: Explain my code

Needs Parts 7 and 8 (interpreter, analyzer) and Phase 41 (v2-arrays). Practice (Part 13) is optional:
without it, skip the "Practise this" section and the button in Practice.

Unzip this kit into `dsa-notebook`, replacing files:
- `docs/EXPLAIN_MY_CODE.md`: the spec
- `tests/explain-fixtures.json`: 14 sample programs with expected results (loop counts measured
  with g++)
- `docs/PLAYGROUND.md`: one fix, see "Also fixed" below
- `PROMPTS-PART14.md` (this file)

Commit: `git add -A && git commit -m "Spec: explain my code"`

---

## Phase 50: code map, patterns, picture chooser

```
Read docs/EXPLAIN_MY_CODE.md fully. Build, as pure functions with unit tests:
1. buildCodeMap(ast): the parts (setup, loops with their nesting, ifs, return/print, recursive
   calls) with line ranges and plain-words descriptions.
2. detectPatterns(ast, trace): every pattern in the table, each with its lesson links and warning.
   A test checks every lesson link points to an existing step.
3. choosePicture(part, ast, trace): the rules table, first match wins.
4. buildSummary(codeMap, verdict): the one-sentence summary.
Run every fixture in tests/explain-fixtures.json: patterns and picture must match exactly.
Run build, lint, test.
```

---

## Phase 51: the explanation page and animation

```
Build #/explain and the "Explain my code" buttons (playground; practice after a verdict).
Page sections in the spec's order: summary, code map (cards jump to chapters), animation with
chapters, complexity card, "Learn this" cards (open the lesson step in the side drawer from
Practice), "Things to check", "Practise this", and the optional AI box.
Pictures: reuse the lesson components (code-run iterations view, loop-run value track and value
bar, v2-arrays cells); build the new call-stack picture (frames push/pop with arguments, locals and
the return value travelling down; narration "Line 3: call sum(3). Waiting for its answer." /
"sum(1) returns 1. Back in sum(2): 1 + 2 = 3.").
Inputs with small defaults and the tip; Examples menu from the fixtures; Share link (lz-string in
the hash) and history of 10.
Same layout and sync rules as lessons (code beside the animation, highlight / Variables /
narration always the same event); the code-layout e2e test covers #/explain with every fixture.
Fixture tests: loopRuns, returns, printedLines / printed, maxStackDepth, time (INFINITE → ∞ stamp),
and no silent frames.
Run build, lint, test.
```

---

## Phase 52: AI plain-words box and polish

```
Add mode "explain" to /api/ask with the system-prompt rules in the spec (facts only, 3-6
sentences, labelled "AI explanation: can make mistakes", privacy note). Unsupported features:
code map + patterns only, with the "I can't animate this yet" message. The 2,000-event cap note.
375px layout, keyboard, reduced motion.
E2E: paste ex-triangle, play, open a "Learn this" link and come back; open a share link; paste code
with a vector and see the honest message.
Run build, lint, test. Commit, push.
```

**Check yourself** on `#/explain`
- Examples → "Triangle nested loop": picture = iteration table; Outer 4, Inner 10, Total 14;
  patterns `counted-1-to-N` + `nested-triangle`, linking to Class 4.
- "Count factors in √N" with N = 36: 6 rounds, returns 9, links to Class 1.
- "Recursive sum": the call stack grows to 4 frames, returns 10.
- Paste `for(int i=1; i<=2^N; i++)`: the ∞ stamp and the XOR warning.
- Pass three values of 10⁹ to pSum with `int s`: prints -1294967296 and the overflow warning links
  to Class 6.

## Also fixed (please apply even if you don't build this part yet)

While making the fixtures I found a mistake in my Class 6 lesson. In C++, `<=` is checked before
`^`, so `i<=10^5` means `(i<=10)^5`, which is never 0: that loop never stops (it does not run 15
times as I wrote). Tested with g++. Paste:

```
Fix two files from me:
1. src/lessons/class-06.json, step "loop-1e5": replace its "extra" with:
   ["O(1) does not mean \"1 iteration\" or \"fast\". It means the count does not grow with N: 10⁵ for N = 10 and still 10⁵ for N = 10⁸. On the chart, the green line is flat.",
    "Careful in real C++: `^` is not \"to the power\", it is XOR (a bit operation, coming in the Bit Manipulation classes). Worse, C++ checks `<=` before `^`, so `i<=10^5` means `(i<=10)^5`, which is never 0: the loop never stops. Write `100000` (or `1e5`) instead.",
    "The playground runs the code exactly as C++ would, so the notes' version stops with \"this looks like an infinite loop\". Change `10^5` to `100000` to see 100,000 iterations and O(1)."]
2. docs/PLAYGROUND.md is replaced by the copy in this kit (new test: C++ operator precedence, so
   `i<=10^5` is `(i<=10)^5` and `i<=2^N` is `(i<=2)^N`). Make sure the interpreter follows C++
   precedence exactly (^ is below the comparison operators) and add those tests.
Run check:lessons and test.
```
