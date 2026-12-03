# Build plan, part 13: the Practice section

Needs Parts 7–9 (interpreter, analyzer, My Notes) and Part 11 (formula language, v2-arrays). Questions
with `requires: "v2-arrays"` need Phase 41 done.

Unzip this kit into `dsa-notebook`:
- `docs/PRACTICE.md`: the full spec (pages, question kinds, judge, file format, progress, AI hints)
- `src/practice/class-00.json` … `class-06.json`: 59 questions (10 coding). Every answer and test
  was computed by a script, and every reference solution was compiled with g++ and passed its tests.
- `PROMPTS-PART13.md` (this file)

Commit: `git add -A && git commit -m "Practice spec + question bank"`

---

## Phase 46: practice data, validation, pages

```
Read docs/PRACTICE.md fully.
1. Types + zod schema for src/practice/*.json, and `npm run check:practice` with every validation
   rule in the spec (including: each output question's code really prints its answer, each code
   question's reference passes its tests and gets exactly its target complexity from the analyzer).
   Run it in `npm test`.
2. Pages #/practice and #/practice/:id as specified: home (progress, Continue, Quick 5, Review
   mistakes, by-class cards, weak topics, filtered list with URL filters and search) and the question
   page with the "Based on" box (chips with ✓ / not-studied state) and the side drawer that shows the
   real lesson step (notes, diagram + animation, code) with "Back to the question".
3. Header link "🎯 Practice". Lesson end card "Practice this class" replacing the inline practice
   list when a practice file exists. Step chip "Practise this: N questions".
Run build, lint, test.
```

---

## Phase 47: answering and checking

```
Read docs/PRACTICE.md "Question kinds and how they are checked" and "Progress, review and notes".
Build the answer areas for mcq, numeric, formula (equivalence by evaluating at N = 1 … 30, implicit
multiplication, friendly parse errors), output (line compare + "Run it" with the trace), think
(model answer + self-check). Hints one at a time, solution rules, Extra label, keyboard shortcuts.
Progress store dsa-notebook:practice:v1 with statuses, attempts, hintsUsed, streak and review
schedule; bookmarks and notes through the My Notes store (practice/{id}), included in export/import.
Unit tests: formula "N(N+1)/2" accepts "(N^2+N)/2" and "0.5*N*N+0.5*N" and rejects "N^2/2";
numeric accepts "1,275" for 1275; output ignores trailing spaces but not missing lines.
Run build, lint, test.
```

---

## Phase 48: the code judge

```
Read docs/PRACTICE.md "Code questions: editor and judge". Build the editor (playground editor,
starter, reset, saved draft), Run, and Submit with the verdicts Compile error / Wrong answer /
Runtime error / Time Limit Exceeded / Accepted / Accepted, can be faster, in that order of checking.
Random tests from constraints + inputs generators (add the "max" generator), compared with the
reference. TLE from the analyzer's complexity at the largest constraint with the Class 6 rule, with
the measured fallback and the "Couldn't check speed" case. Link TLE and overflow messages to the
lesson steps in the question's topics.
Tests, for every code question in src/practice: the reference gets Accepted; the starter gets Wrong
answer; plus these planted versions:
- c01-q6 with a loop to N (O(N), N up to 10⁹) → TLE;
- c04-q6 with two nested loops → TLE;
- c03-q9 with a loop (O(N), N up to 10⁴) → "Accepted, can be faster";
- c06-q6 with `int s` → Wrong answer on [10⁹, 10⁹, 10⁹] with the overflow note;
- c05-q7 that returns 0 when k is missing → Wrong answer.
Run build, lint, test.
```

---

## Phase 49: Satya Sir hints, polish, check

```
Read docs/PRACTICE.md "Satya Sir hints". Add mode "hint" to /api/ask with the extra system-prompt
rules and the 3-per-question-per-day limit (fallback: next written hint). Then accessibility
(aria-live verdicts, keyboard), 375px layout (drawer as full-screen sheet), reduced motion.
E2E (Playwright): open #/practice, solve one question of each kind, open a "Based on" chip and come
back, submit a wrong and a right answer to c01-q6, check progress survives a reload.
Run build, lint, test. Commit, push.
```

**Check yourself**
- #/practice shows 8 classes and 59 questions; Class 3 has 11.
- c01-q6 (count factors): the "Based on" box shows 4 Class 1 steps; tap one, the step opens in the
  drawer with its animation, then "Back to the question".
- Submit countFactors with `i<=N`: TLE, with a link to "Count Factors Optimization".
- c03-q5: type `(N^2+N)/2`: correct.
- c06-q6: keep `int s`: Wrong answer with the overflow note.
- Answer something wrong, then open "Review mistakes": it's there.

Send me the link when it's live.
