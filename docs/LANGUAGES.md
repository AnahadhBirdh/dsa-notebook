# Multiple languages (spec)

Students can write code in **C++, C, Python and Java**. The playground, Explain my code, the
complexity analyzer and the Practice judge must work the same way, and be **exactly right for each
language's rules**. This part adds the shared core and **C**; Python and Java follow (ROADMAP.md).

## Architecture: one core, a front end per language

```
source code ──► front end (per language) ──► IR (shared program form) ──► interpreter + trace
                 · parser                                               ──► complexity analyzer
                 · language rules (types, operators, built-ins)         ──► Explain my code
                 · error messages in that language's words              ──► Practice judge
```

- **IR** (intermediate representation), in `src/lang/ir.ts`: functions (name, params with types,
  return type), statements (declare, assign, compound assign, if/else, for, while, do-while, break,
  continue, return, expression statement, block), expressions (literals, variables, unary/binary
  operators, calls, array index, ternary), types (`int32`, `int64`, `float64`, `bool`, `char`,
  `void`, `array<T, dims>`), and the **source line and column** of every node (so the highlight
  works for every language).
- Every operator node carries its **exact semantics** chosen by the front end, e.g. `div: "trunc"`
  (C/C++/Java) or `div: "floor"` (Python `//`), `overflow: "wrap32"` / `"wrap64"` / `"none"`
  (Python ints). The interpreter only follows the node; it never guesses the language.
- Trace events, narration templates, the Variables panel, pictures, the analyzer and the judge all
  work on the IR, so they need no per-language code. Narration shows code **as the student wrote
  it** (the original source text of the node), not the IR.
- Front ends live in `src/lang/cpp/`, `src/lang/c/` (later `python/`, `java/`).

## The language rules (must be exact)

| | C++ | C | Java (later) | Python (later) |
|---|---|---|---|---|
| int size / overflow | 32-bit, wraps (+ warning) | 32-bit, wraps (+ warning; technically undefined in C, gcc wraps) | 32-bit, wraps | unlimited, never overflows |
| long / long long | 64-bit (course convention: long 8 B) | `long long` 64-bit; `long` 64-bit (course convention) | `long` 64-bit | (no types) |
| `-7 / 2`, `-7 % 2` | -3, -1 | -3, -1 | -3, -1 | `-7 // 2` = -4, `-7 % 2` = 1; `/` gives a float (3.5) |
| `^` | XOR, lower than `<=` | same | XOR, lower than `<=` | XOR (`**` is power) |
| Output | `cout <<`, `print()` (course) | `printf` with %d %i %ld %lld %u %c %s %f %.Nf %%, width and `-` | `System.out.println/print/printf` | `print(…, sep, end)` |
| Input | `cin >>` | `scanf` with `&x` | `Scanner` | `input()` |
| bool | `bool` | `bool` from `<stdbool.h>` (or int) | `boolean` | `True`/`False` |
| Arrays | fixed, `int a[n]` | fixed, `int a[n]` (VLA, C99) | `int[] a = new int[n]`, `.length` | lists (`len`, `append`) |
| Space in bytes (Class 6) | int 4, long 8, char 1, bool 1, double 8 | same | same sizes for primitives | no byte sizes: show Big O and element counts ("about 3 values + a list of N") |

Signed overflow note for C/C++: the playground wraps around (what gcc does without optimisation)
and always shows the overflow warning, so students learn the bug instead of seeing random output.

## C front end (this part)

- Headers: `#include <stdio.h>`, `<stdbool.h>`, `<math.h>`, `<limits.h>`, `<stdlib.h>` are accepted
  (others: friendly "not supported yet" error).
- Everything from the C++ front end that is valid C: functions, loops, arrays (1D, 2D, VLA), `long
  long`, `char`, comments `//` and `/* */`, `INT_MAX` etc.
- `printf` and `scanf` exactly as above. `printf` must format like gcc (tested by
  `tests/c-semantics.json`). `scanf` reads from the **Input (stdin)** box.
- Not C: `cout`, `cin`, `using namespace`, references `&` in parameters, `bool` without
  `<stdbool.h>`, `vector`. Each gives the right error, e.g. "`cout` is C++. In C, use
  `printf(\"%d\\n\", x);`".
- Errors in C's words, and the void rule from Class 6.5 exactly: `printf("%d", max(50,40))` with
  `void max(…)` → "Line 92: max(50,40) returns nothing (void), so there is nothing to print. Rule 7
  in the notes: you cannot store or print a call to a void function." (gcc says "invalid use of void
  expression"; show both).

## Input (stdin) box

Playground and Explain my code get an **Input** box (shown when the code reads input: `scanf`,
`cin`, later `input()` / `Scanner`). Reading past the end gives "The program wanted more input
(line 5), but the Input box is empty." This also adds `cin >>` to C++.

## Choosing the language

- A language picker (C++ · C · Python · Java) in the Playground, Explain my code and Practice code
  questions. Languages not available yet are shown disabled with "coming soon".
- The choice is remembered (localStorage `dsa-notebook:lang:v1`).
- Auto-detect when code is pasted: `#include <stdio.h>` + `printf` → C; `#include <iostream>` /
  `cout` → C++; `def ` / `print(` without `;` → Python; `public static` / `class` → Java. Show "Looks
  like C: switch?" rather than switching silently.
- Lessons show code in the language of the notes (`source.language` of the lesson: Class 6.5 is C,
  the others C++). "Try it" opens the playground in that language.
- Practice: each code question has starter and reference per language (`tests/practice-c.json` adds
  C for all 10). The judge runs the reference in the same language. Expected answers are the same
  for every language.

## Complexity per language

The analyzer runs on the IR, so the rules in COMPLEXITY.md apply unchanged. Per language only the
cost model and space sizes differ:
- C: same as C++ for everything in the course; `printf`/`scanf` cost 1 per call.
- Python (later): `len` O(1), slicing O(k), `in` on a list O(N), on a set/dict O(1) average,
  `list.append` O(1) amortised, `insert(0, x)` O(N); ints don't overflow, so constraint-based type
  advice ("use long") is replaced by "Python ints never overflow".
- Java (later): `ArrayList`/`HashMap` like `vector`/`unordered_map`.

## Tests (release rule: 0 wrong, for every language added)

- `tests/complexity-golden-c.json`: C versions of all 35 golden v2 programs. Each compiled with gcc
  -std=c11 and run next to the C++ original: identical outputs (stored as `sampleOutput`). The
  analyzer must give the same focus, size, time and aux as the C++ case.
- `tests/c-semantics.json`: 8 programs with the exact gcc output (division/modulo of negatives,
  overflow wrap, printf formats and widths, XOR precedence, char arithmetic, scanf with stdin, the
  Class 6.5 file's compile error and its output once fixed).
- `tests/practice-c.json`: C starter and reference for every practice code question; each reference
  was compiled with gcc and passes all its tests. The judge must accept the reference and reject the
  starter, as in C++.
- All existing suites keep passing after the IR refactor (no behaviour change for C++).
