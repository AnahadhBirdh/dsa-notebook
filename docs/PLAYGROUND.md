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

Enough for the loop, maths and time-complexity classes, simple recursion and (v2) arrays. Anything
else gets a friendly error, never a crash.

Supported:
- Ignored lines: `#include …`, `using namespace std;`
- Functions: `void`, `int`, `long`, `long long`, `bool`, `double` return types; `int` / `long` /
  `long long` / `double` / `bool` parameters; calls between functions; recursion (depth limit 2,000). `main` may
  exist but is not required.
- Declarations: `int a = 5, b;` (also `long`, `long long`, `bool`, `double`). `long` is 8 bytes and
  64-bit, as in the mentor's notes ("long z → 8B").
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

Not supported yet (clear message "Not supported in the playground yet: strings"): strings,
structs, pointers, stack / queue / priority_queue, other headers' functions. They come in later
versions (v3-strings, v5-pointers, v6), when the course reaches them. Arrays are **v2-arrays**
(below). **v4-stl** (vector, pair, map / set, unordered_map / unordered_set, range-for, `auto`, the
algorithm / numeric functions and LeetCode-style `class Solution`) is specified in docs/STL_V4.md.

Names: a variable the code declares **hides** a built-in with the same name, as in real C++
(`int max = INT_MIN;` then `max = arr[i];` works; Class 5 `max4`).

### v2-arrays (needed from Class 5: search, max4; Class 6: space of arrays)

- Parameters: `int arr[]`, `long arr[]`, `long long arr[]`, `bool arr[]`, `double arr[]` (also with a
  size written in: `int arr[N]`). Passed by reference, as in C++: changes inside the function are seen
  by the caller.
- Local arrays: `int a[10];`, `int a[N];` (size from a variable, as the notes write it), 2D:
  `long d[N][N];`, initialisers `int a[5] = {1, 2, 3};` (the rest are 0) and `int a[] = {4, 5};`.
- Indexing `a[i]`, `d[i][j]` in expressions and on the left of `=`, `+=`, `++` etc.
- **No garbage, no silent bugs:** reading an element that was never given a value is an error:
  "Line 4: `a[2]` is read before it was given a value (in real C++ it would be a random garbage
  value)." An index out of range is an error: "Line 4: `arr[5]` is out of range: arr has 5 elements
  (indexes 0 … 4)." (also negative indexes). Never crash, never read outside the array.
- Size: an array bigger than 10,000,000 elements stops with "Line 3: array too big for the
  playground".
- Constants: `INT_MIN`, `INT_MAX`, `LLONG_MIN`, `LLONG_MAX` (`#include <climits>` is ignored like any
  include).
- **Inputs:** an array parameter gets a text box for values separated by commas ("7, 3, 9, 1, 5"),
  with buttons "Random", "Sorted", "Reverse" that fill it with N values (N = the value of a parameter
  named `N`, else 10). If the array has fewer values than N, show a warning before running: "arr has 5
  values but N = 10: reading arr[5] will stop with an out-of-range error."
- Output: a `bool` return prints `true` / `false` ("search(…) returned true").
- **Variables panel and trace:** arrays as a row of cells with indexes under them; the cell being read
  or written is outlined (blue for read, green for write); any loop variable used as an index (`i`)
  is drawn as a pointer above its cell. 2D arrays as a small grid (first 8 × 8).
- Trace narration additions:
  - read: "Line 3: check `arr[i] == k` → arr[2] = 9, 9 == 4 → **false**."
  - write: "Line 5: `max = arr[i]` → max goes from 3 to **8**."
  - array declared: "Line 3: create `a` with **5** elements (no values yet)."
- Space (docs/COMPLEXITY.md): arrays declared in the function count as auxiliary space (count × size
  of the type); array **parameters** are input space, not auxiliary.
- Complexity measurement uses the step's `problem.inputs` generators ("random", "sorted",
  "reverse", "equal", and "missing" for a key that is not in the array: the worst case of a search).
- **Ships only when every golden case marked `requires: "v2-arrays"` passes with 0 wrong.**

Errors, always with line and column and in plain words:
- syntax: "Line 2, col 18: expected ';' after `i<N`"
- unknown name: "Line 4: `s` is used but never declared"
- same name twice: "Line 5: `ar` is already declared on line 2" (Class 6, page 5)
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

## Time & space complexity

The **Complexity** tab is specified in full in **docs/COMPLEXITY.md** (static analysis + measurement,
the mentor's space conventions, targets and the correctness check, the golden test suite). The old
"estimate by running only" approach is replaced by it.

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

v2-arrays tests: Class 5 `search` with arr = [7, 3, 9, 1, 5], N = 5: k = 7 → true after 1 iteration,
k = 5 → true after 5, k = 4 → false after 5; `max4` with [3, 8, 2, 5, 9, 1], N = 6 → 8 (loop runs 4
times); Class 6 `Sum4` with [5, 2, 7, 1, 9, 3] → 15, `maxarr` with [3, 8, 2, 5, 9, 1] → 9, `pSum`
with three values of 10⁹ prints 3000000000 (long) and, with `int s`, wraps to -1294967296 with an
overflow warning; `10^5` evaluates to 15 (XOR, as in C++), and operator precedence follows C++ exactly, so `i<=10^5` is `(i<=10)^5` (never 0 → runaway stop) and `i<=2^N` is `(i<=2)^N`; reading an unset element and `arr[5]` on a 5-element array give the errors above; a local
`int max` hides the built-in `max`; changes to an array parameter are seen by the caller.
