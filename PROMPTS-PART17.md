# Build plan, part 17: analyzer robustness

Goal: correct time/space for every kind of code students write, in any style, and never a confident
wrong answer. Build after Part 16 (C); everything here also runs through the shared IR.

Unzip this kit into `dsa-notebook`:
- `docs/ROBUSTNESS.md`: verdict kinds, safety net, the new suites and how they score, the fixes kept
  from Part 15 (unsupported-feature message + estimate, stale results, fixed-size wording)
- `tests/complexity-golden-v3.json`: 29 more classic algorithms, measured with g++
- `tests/complexity-variants.json`: style variants of every v2/v3 program (each verified with g++ to
  print exactly the same results as its original)
- `tests/complexity-fuzz.json`: 300 random loop programs with measured ground truth
- `tests/complexity-golden-c-extra.json`: C versions of the 2 newest v2 cases
- `tests/measure-golden.py`, `tests/make-variants.py`, `tests/fuzz.py`: the scripts that made them
  (for adding cases later; they need g++ and python3)
- `PROMPTS-PART17.md` (this file)

Commit: `git add -A && git commit -m "Robustness suites"`

---

## Phase 60: run the new suites, don't fix yet

```
Read docs/ROBUSTNESS.md. Add complexity-golden-v3.json, complexity-variants.json and
complexity-fuzz.json to the golden harness with the scoring rules in the spec (fuzz: exact match, or
unknown, or an upper bound not smaller than the truth; anything else is wrong). Run them on the
current analyzer, don't fix anything yet, and show me:
- v3: right / wrong / unknown, and the wrong cases;
- variants: right / wrong per style (reformat, no-braces, allman, pre-increment, plus-equals-1,
  i-equals-i-plus-1, for-to-while, hoisted-loop-var, renamed, base-early-return, base-guard,
  combo-1/2/3), and which originals fail in which styles;
- fuzz: exact right / upper bound / unknown / wrong, wrong ones grouped by shape;
- the failure groups you see.
```

Send me that report first.

---

## Phase 61: verdict kinds and the safety net

```
Implement "Verdict kinds" and the safety net from docs/ROBUSTNESS.md: every time/space answer has a
kind (exact | worst case | upper bound | cannot determine), shown in the UI with the labels in the
spec; static vs measured disagreement → "Can't determine: my two checks disagree" + report button.
Re-run every suite and show the summaries.
```

---

## Phase 62: fix the failure groups

```
Fix the analyzer by failure GROUP, never by special-casing one program: each fix must make the whole
family pass (all its style variants). Target: golden, v2, v3, variants and explain fixtures at 0
wrong; fuzz at 0 wrong (unknowns allowed, but list them). Add the classes O((log N)²) and
O(N² log N) if missing. Show me all summary lines and the remaining fuzz unknowns grouped by shape.
```

---

## Phase 63: unsupported features, stale results, wording, report flow

```
Implement the section "Unsupported features: still useful, never confusing" and "How to add a case"
step 1 (the report: pre-filled text the student can copy/send, nothing uploaded without consent).
Add the findDuplicates/unordered_set program to tests/explain-fixtures.json as specified. Add
tests/complexity-golden-c-extra.json to the C suite. Run everything, commit, push, deploy, and send
me all summary lines.
```

**Check yourself** on the live site
- Paste the merge sort from earlier in "no braces" style and in Allman style: same answer.
- Paste the findDuplicates program (unordered_set): clear "not supported yet" message, O(N) average
  time, O(N) space, no old banner.
- Quick sort: "O(N²) worst case (already sorted input); average O(N log N)".
- The trial-division prime counter: "O(N√N), upper bound".
