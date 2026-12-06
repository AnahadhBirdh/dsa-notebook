# Build plan, part 29: Playground, Practice, Theory, My Notes and the AI helper

Run this after Part 28. It redesigns the other four pages and the AI helper in the v2.5 style (one
screen, cards, no page scroll) and removes the Learn / Revise switch.

Unzip this kit into `dsa-notebook`, replacing files:
- `docs/PAGES_V2_5.md` (new): read it first
- `design/pages/*.dc.html` (new): the design sources (they need the design canvas; never import
  them)
- `design/screenshots-pages/*.png` (new): how each page must look
- `PROMPTS-PART29.md` (this file)

Commit: `git add -A && git commit -m "Spec for pages v2.5"`

Rules: every phase builds, lints and tests, and commits as `Phase NN: …`. Golden tests must not
change. Deploy only at the end of Phase 115.

---

## Phase 110: one header, no Learn / Revise

```
Read docs/PAGES_V2_5.md section 0. Make the header identical on every page (nav, moon, Ask Satya
Sir with the / hint). Remove the Learn / Revise switch, its global mode, its stored setting (clear
it once) and all code that only served it. Move My Notes to Shift + N and update every hint that
mentions the old key. Check that lessons, home, practice, playground, theory and my notes still
work, and list what you removed.
```

## Phase 111: Playground

```
Read docs/PAGES_V2_5.md section 1 and look at design/screenshots-pages/p29-pg.png. Rebuild the
Playground: the title row (Load code from a lesson, C | C++, Share link in the URL hash), the
editor with its run bar and the dark Output card, the scene card in the middle with the scene
picked from the code's shape (and the KEY saying which), and Variables + Complexity on the right
(the iterations-it-really-ran bars, the growth sentence, Will it TLE?, Explain my code). It must
fit one screen at 1440 × 900 and 1280 × 720.
```

## Phase 112: Practice

```
Read docs/PAGES_V2_5.md section 2 and look at p29-pr.png. Rebuild Practice as the three-column
question view (progress, filters and the question list on the left; the question card with the
answer area for each type in the middle; target, hints, learn-it-again and Next on the right).
The first visit opens the next unsolved question. Keep the judge, the review queue and the
progress exactly as they work now.
```

## Phase 113: Theory and My Notes

```
Read docs/PAGES_V2_5.md sections 3 and 4 and look at p29-th.png and p29-nt.png. Rebuild Theory
(the grouped list with search, the article with From the notes, a Try it widget for every existing
page, The rule, callouts and Check yourself, and the right column with the outline, the steps that
use it and Practise this). Rebuild My Notes (folders, tags and classes; note cards; the editor
with the linked step, the quoted line, Write/Preview, Review and Quiz me). Notes stay on this
device; Export keeps working.
```

## Phase 114: the AI helper

```
Read docs/PAGES_V2_5.md section 5 and look at p29-ai.png and p29-pgai.png. Rebuild Ask Satya Sir as
one slide-in panel for every page: the About chip per page, the short first-use card, suggested
questions, answers with source chips (notes page, link into a beat), Helpful, Copy, Save to My
Notes, follow-up chips, and the Explain / Hint only / Quiz me modes. Hint mode must never give the
full solution: add that to the system prompt and enforce it on the reply as specified. Keep every
security rule (no key in the client, BYOK only in the browser, My Notes never sent).
```

## Phase 115: checks and deploy

```
Add the checks from docs/PAGES_V2_5.md section 6 and make them all pass, then run all the earlier
checks. Take screenshots at 1440 × 900 of each page, next to the pictures in
design/screenshots-pages/, plus the AI panel in each mode. Then deploy and send me the report.
```

**Check yourself**
- The Learn / Revise switch is gone, and the header looks the same on every page, with Ask Satya
  Sir always there.
- In Playground, paste nested loops, press Run, and watch rows of cubes with the real complexity
  on the right.
- Practice opens straight on a question, with hints, a Next button and the list on the left.
- Theory pages have a Try it box and links back to the lessons.
- My Notes shows cards and an editor, linked to the steps.
- Ask Satya Sir slides in from the right on every page, and Hint only never gives the answer.
