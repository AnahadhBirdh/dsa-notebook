# Build plan, part 19: Class 6.5 (Functions), the first C lesson

Needs Part 16 (C front end, Input box) and Part 15 (traces step into calls with a call stack).
Parts 17 and 18 are not required, but do them first if they are next in your list.

Unzip this kit into `dsa-notebook`, replacing files:
- `docs/LESSON_FORMAT.md`: new section "Whole programs, input, expected results and call-stack
  boxes": `code-run` gets `entry`, `stdin`, `callStack: "boxes"`, `expectOutput`, `expectError`,
  `expectWarning`, `expectReturn`, `outputBefore`; `problem` gets `stdin` / `expectOutput` /
  `tests[].expectOutput`; decimal class numbers
- `docs/PLAYGROUND.md`: new section "Functions (Class 6.5)": the rule-7 error, re-declared
  parameter, return-with-value in void, missing return, use before definition, nested functions,
  with gcc's and g++'s exact words and our messages
- `tests/practice-c.json`: +4 C versions (fact, nCr, sumEven, isPerfect)
- `later/class-06-5.json`: the lesson (40 steps, 12 sections). Move it in Phase 70
- `later/practice-class-06-5.json`: 10 practice questions (4 code). Move it in Phase 70
- `PROMPTS-PART19.md` (this file)

Commit: `git add -A && git commit -m "Spec + lesson for Class 6.5"`

---

## Phase 68: whole programs in lessons

```
Read docs/LESSON_FORMAT.md "Whole programs, input, expected results and call-stack boxes".
1. code-run: support entry "main" (no args), stdin (fills the interpreter's Input box), and
   callStack "boxes": one box per call like the notes (function name on top, its own variables
   inside, newest on top, appears on the call frame, removed on the return frame). Reuse the
   playground's call-stack data; do not build a second interpreter path.
2. expectError: show the notes' code's error inline first (line numbers of step.code), narrate it,
   then run runAs if given. runAs line numbers map back to step.code (added #include lines are not
   counted).
3. check:lessons runs every expectOutput / expectError / expectWarning / expectReturn /
   outputBefore with the interpreter in the lesson's language and fails on any difference.
   problem.stdin / expectOutput / tests[].expectOutput are checked the same way.
4. Types, schema, validation rules from the spec. Samples in #/dev/diagrams: a main program with
   stdin, a two-function program with boxes, a compile error + runAs.
Run build, lint, test.
```

---

## Phase 69: function rules in the interpreter

```
Read docs/PLAYGROUND.md "Functions (Class 6.5)". Implement every row of the table for C and C++
with the messages as written (rule numbers included), and the call/return trace narration.
Important details:
- the missing-return stop happens only when that path runs (half(10) prints 5, half(7) stops);
- `return 5;` in a void function: C warns and runs, C++ is an error;
- function below main: C warns and runs, C++ is an error;
- an unused return value is never an error (rule 5).
Add the "Tests" paragraph of that section as interpreter tests (every expected value there was
produced by gcc/g++). Re-run the golden suites (they must stay at 0 wrong) and show me the
interpreter test summary.
Run build, lint, test.
```

---

## Phase 70: add Class 6.5 and its practice

1. Move `later/class-06-5.json` into `src/lessons/` and `later/practice-class-06-5.json` to
   `src/practice/class-06-5.json`.
2. Paste:

```
I added src/lessons/class-06-5.json (language C) and src/practice/class-06-5.json. Run
check:lessons and the practice checks, and fix any problem in the APP (not the content files; tell
me if you think a content file is wrong). Make sure: the home page lists Class 6.5 between Class 6
and the next class; the code panel and "Try it" use C; every step renders with no placeholder; all
expect* values pass; the quiz steps (Q8–Q15) hide the answer and the run until the student guesses;
the call-stack boxes in Q12–Q15 show main and sum with their own a and b; the practice code
questions run in C and C++ and their references pass; the code-layout e2e test passes for all
Class 6.5 code steps; the "no silent frames" and sync tests cover the new lesson. Run build, lint,
test, and check the class at 375px width.
```

**Check yourself** (open the PDF next to the app)
- Factorial (page 2): with Input 4 the trace ends with f = 24; the "Try it" step with 13 prints
  1932053504 and shows the overflow warning on `f=f*i;`.
- nCr (page 3): the code shows the notes' line `Nf/(NRf)*(Rf)`; the Extra box explains why it gives
  40; the animation runs the fixed copy and prints 10.
- Rules (code file): `fact(4)` → a box "fact: n = 4" appears, returns 24, the box disappears and
  `fact(4)` becomes 24 on line 12. void max: first the red error on line 16 ("Rule 7"), then the
  fixed copy prints "max 20" and "max = 50".
- Sum of evens (page 5): Way 1 runs 5 times for N = 10, Way 2 runs 10 times; both say O(N), O(1)
  from the notes.
- Quizzes: Q8 Hi / Welcome / Home, Q9 "Hi Hello", Q10 "1 Hello", Q11 "Even Hello", Q12 300,
  Q13 300, Q14 50, Q15 error on line 2.
- Confusing rules (page 13): the first runs with a warning and prints 5; the second prints 5 and
  then stops: "half ended without returning a value".
- isPerfect (page 16): the "else return false" version returns false for 9; the right one is
  O(√N), true for 36 (6 iterations), false for 24 (4 iterations).

**For the mentor (Review mode shows these 6 flags):** agenda items 1 and 4 have the same name; the
nCr brackets; "max %d" vs "max = %d" in the code file; s counted as 4 B though it is returned;
"should return in all values" read as "on all paths"; which LeetCode questions were solved.
Also: Quizzes Q1–Q7 are not in the PDF or the code file (the file only has the comments "Q3 : done", "Q4 : done", "Q5", "Q6", "Q7").
