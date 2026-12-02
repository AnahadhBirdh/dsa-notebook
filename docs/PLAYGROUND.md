# The code playground (spec)

Students edit the notes' code (or write their own), run it, and see what happens: output, how many
times each loop ran, errors, an **estimated time complexity**, and a line-by-line trace. Everything
runs **in the browser** with our own small interpreter, so it is free, instant and works offline.

The playground is the student's own experiment space, not the mentor's notes. It is always labelled
**"Playground: your own experiments, not part of the notes"**, in the guide style.

## Where it appears

- Every step that has `code` shows a button under the code panel: **"✏️ Try it: edit & run"**.
  It opens the playground with an editable **copy** of that code ("Reset to the notes' code" puts it
  back). The notes' code panel itself never changes.
- A standalone page `#/playground` (link in the header) with an empty template.
- Drafts are saved per step in localStorage (try/catch), with a "Clear my draft" button.

## The language: a small part of C++

Enough for the loop, maths and time-complexity classes, and simple recursion. Anything else gets a
friendly error, never a crash.

Supported:
- Ignored lines: `#include …`, `using namespace std;`
- Functions: `void`, `int`, `long long`, `bool`, `double` return types; `int` / `long long` /
  `double` / `bool` parameters; calls between functions; recursion (depth limit 2,000). `main` may
  exist but is not required.
- Declarations: `int a = 5, b;` (also `long long`, `bool`, `double`)
- Assignments: `=`, `+=`, `-=`, `*=`, `/=`, `%=`; `++` / `--` (prefix and postfix)
- Control: `if` / `else if` / `else`, `for`, `while`, `do … while`, `break`, `continue`, `return`,
  `{ }` blocks
- Expressions: integer and decimal literals, `true` / `false`, variables, `+ - * / %` (C++ integer
  division and remainder truncate toward zero), `< <= > >= == !=`, `&& || !`, parentheses, the
  ternary `?:`
- Built-ins: `sqrt`, `abs`, `min`, `max`, `pow` (returns double)
- Output: `print(a, b, …)` (the course's pseudo-function: prints values separated by spaces, then a
  new line) and `cout << a << " " << b << endl;` (also `"\n"`)
- Integer behaviour like real C++: `int` is 32-bit and **wraps on overflow**; `long long` is 64-bit
  (use BigInt). When an overflow happens, show a warning with the line: "Line 3: int overflow:
  46341 * 46341 doesn't fit in int. Use long long." (This teaches the `i*i` overflow from Class 1.)

Not supported yet (clear message "Not supported in the playground yet: arrays"): arrays, vectors,
strings, structs, pointers, input (`cin`), other headers' functions. Arrays and strings come in a
later version, when the course reaches them.

Errors, always with line and column and in plain words:
- syntax: "Line 2, col 18: expected ';' after `i<N`"
- unknown name: "Line 4: `s` is used but never declared"
- type: "Line 5: % needs whole numbers"
- runtime: "Line 3: division by zero"
- runaway: "Stopped after 10,000,000 loop iterations: this looks like an **infinite loop**. Check
  how the loop variable changes (Line 2)." (the line of the loop that ran the most)
- recursion: "Stopped: more than 2,000 nested calls (Line 6). Is the base case missing?"

## Running

- The entry function: a dropdown of the code's functions (default: the first one that is not `main`).
  One input box per parameter (default: N = 10, M = 5, others 0).
- **Run** executes in a **Web Worker** with a hard 3-second timeout (terminate the worker after
  that), so an infinite loop never freezes the page.
- Results, in tabs:
  - **Output**: what was printed, plus the return value ("fun(10) returned 4").
  - **Iterations**: for every loop, its line and how many times its body ran in total
    (e.g. "Line 2 `for(int i=1; i<N; i=i*2)`: 4 times"), and the grand total. For nested loops, the
    inner loop's count per outer value (first 10 shown).
  - **Complexity**: see below.
  - **Trace**: see below.
- "Ask Satya about my code" and, on errors, "Ask Satya about this error" (see AI_ASSISTANT.md).

## Estimated time complexity

"Estimate complexity" runs the entry function several times while growing N (the first integer
parameter; others stay as typed), counting **total loop-body executions + function calls** as the
work done:
- N = 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096, … doubling while each run stays under
  2,000,000 counted steps and the whole estimate under 2 seconds (at least 5 sizes, else say "too
  slow to measure: likely exponential or worse"). For exponential candidates, also run N = 1…20.
- Candidates: O(1), O(log N), O(√N), O(N), O(N log N), O(N²), O(N³), O(2^N).
- For each candidate f, compute work(N) / f(N) for the 4 largest sizes; pick the candidate whose
  ratios vary least (coefficient of variation). Accept only if that variation is < 0.15; otherwise
  say "Couldn't tell: the growth looks irregular" and show the table anyway.
- Show: a table N | work, a small log-scale chart of work against N with the chosen curve drawn
  through it, and the verdict:
  > **≈ O(√N)**: when N doubles, the work grows about 1.41×. *(Estimated by running your code, not a
  > proof.)*
  plus the predicted time for N = 10^9 and N = 10^18 at 10^8 iterations per second (the rule from
  Class 1), e.g. "N = 10^18: about 10 sec", using the fitted constant.
- Unit tests (from the notes): countfactor → O(N); countFactorsOpt → O(√N); halving `while(i>1)
  i=i/2` → O(log N); doubling `for(i=1;i<N;i=i*2)` → O(log N); two loops N then M (M fixed) → O(N);
  nested i≤N, j≤N → O(N²); nested i≤N, j≤i → O(N²); nested i≤10, j≤N → O(N); the `l` declared
  outside → O(N); `for(i=0;i<N;i=i*2)` → reports an infinite loop instead of a complexity.

## Trace (step through)

For small inputs (all counted steps ≤ 2,000), "Step through" records every executed statement and
plays it with the shared animation controls:
- the current line highlighted in the editor (read-only while tracing);
- the **Variables** panel (same component as the lessons): every variable in scope with its value,
  changed values flashing with the old value struck through, and the condition being tested;
- the output so far;
- **narration generated from the event**, in the guide style, e.g.:
  - declaration: "Line 2: create `i` = **1**."
  - condition: "Line 2: check `i < N` → 4 < 10 → **true**, go inside." / "… → **false**, leave the loop."
  - assignment: "Line 2: `i = i*2` → i goes from 4 to **8**."
  - print: "Line 3: print → output **4**."
  - if: "Line 5: `N % i == 0` → 10 % 3 = 1 → **false**, skip the block."
  - call / return: "Line 7: call `fun(5)`." / "Line 9: return **4**."
Because the trace comes from real execution, the highlight, variables and narration are always in
sync, for any code a student writes.

## Tests for the interpreter

Run every code block in `src/lessons/*.json` through the interpreter (with N = 10 unless the step
says otherwise) and check: it parses; the loops' iteration counts equal the lesson's own numbers
(e.g. countfactor(10) = 4 and its loop runs 10 times; countFactorsOpt(36) = 9 with 6 iterations;
the Class 3 loops: 100, 48, N, N, N + M, log₂16 = 4 for halving, 4 for doubling to 10, ∞ for
`i = 0; i = i*2`, nested totals 10 / 30 / 9 / 10 / 10). Plus language tests: integer division
truncates toward zero (-7 / 2 = -3, -7 % 2 = -1), int overflow wraps and warns, `long long` doesn't
overflow at 10^18, syntax errors report the right line.
