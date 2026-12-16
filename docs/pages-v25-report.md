# Pages v2.5 report (Part 29, Phases 110–115)

docs/PAGES_V2_5.md. Screenshots at 1440 × 900 in `design/compare-v2-5/phase115/`, and each page
next to its design picture in `design/compare-v2-5/phase115/vs-design/`.

## What changed, page by page

### Phase 110: one header, no Learn / Revise
- The header is the same on every page: the five nav pills, the moon, and **Ask Notebook AI** with its
  `/` hint (it stays visible, marked as open, while the panel is open).
- **Removed:** the Learn / Revise switch (`ModeSwitch.tsx`), its global mode (`src/lib/learnMode.ts`),
  its stored setting (`dsa-notebook:mode:v1`, cleared once when the app starts), and the code that
  only served it (the Revise branch in the scene view, the diagram panel and the notebook). Lessons
  now always open on *See it*, and the theory cards always show.
- **My Notes moved to Shift + N.** `N` alone still opens the lesson notebook. Every hint that named
  the old key was updated (step tools, the My Notes page, the animation keys line).
- There is now one AI panel for the whole app, hosted in the app shell. Each page says what the
  panel is about.

### Phase 111: Playground
- Title row: Load code from a lesson, a C | C++ switch, and Share link (the code goes in the URL hash).
- Editor card: Clear, Format, the function to run, N chips (4 / 10 / 10³ / 10⁵ or your own), and Run.
  Below it, the dark Output card with Output / Errors / Warnings tabs.
- The middle scene is picked from the code's shape (nested loops, halving, a single loop, and so on),
  and the KEY strip says which shape it found.
- Right column: Variables, and Complexity (the iterations it really ran at N = 10 / 100 / 1,000, the
  growth sentence, *Will it TLE?*, How we know, and Explain my code).

### Phase 112: Practice
- `#/practice` opens the next unsolved question directly (the filters are kept).
- Three columns: progress, filters and the question list on the left; the question card in the
  middle; hints, Show the solution, **✦ Ask for a hint (no answer)**, Learn it again and Next on the right.
- The judge, the review queue and progress work exactly as before.

### Phase 113: Theory and My Notes
- Theory: the list of pages grouped by class, with search; the article with *From the notes* (the
  mentor's real lines, with their pages), a **Try it** widget on all 5 pages, *The rule* (an item of
  the page's own Recap), and the page's sections; on the right, *On this page*, *See it in the
  lessons* and *Practise this*.
- My Notes: folders (all / bookmarks / review / highlights / export), tags and classes; note cards;
  and an editor with the linked step, the quoted notes, Write / Preview, Review and ✦ Quiz me. Notes
  stay in this browser, and Export still works.

### Phase 114: the AI helper (Ask Notebook AI)
- One panel slides in on every page: a 420px card under the header (full screen on phones).
- **About chip** per page: "Class 4 · step 11 · …", "Practice · …", "Your code", "Theory · …", or
  "the course". ✕ asks without that context, and "sends: …" says what goes to the server.
- A short first-use card: what is sent and what is never sent (your own notes, bookmarks and
  progress, your name), the Gemini free-tier notice, and the option to use your own key.
- Suggested questions per page. Answers have source chips (the notes page and a link to the step),
  Helpful 👍 👎, Copy, Save to My Notes, and follow-up chips.
- Modes: **Explain**, **Hint only** (HINT n OF 3, Next hint, I got it ✓) and **Quiz me** (option cards).
- **Hint only never gives the full solution.** The system prompt says so, and every reply is checked:
  a reply with a code block longer than 2 lines is replaced by *"I can only give hints in this mode…"*.
  The check runs on the server and again in the browser, so it also covers replies that come from a
  student's own key.
- Security rules unchanged: no key in the client, your own key only in your browser, My Notes never sent.

## Fixed while checking (Phase 115)
- **Hint only and Quiz me were never sent to the server.** The request is built field by field, and the
  new `style` field was missing, so the server answered in Explain mode. Fixed in `src/lib/ownKeyClient.ts`.
- **Quiz answers** that write "Answer:" / "Why:" in a different case now still show as option cards.
- **Accessibility:** the lesson's notebook tab now uses its visible text ("NOTEBOOK · NOTES · WHY · TIPS")
  as its name, so voice control can find it. The playground editor's scroll area can now be reached
  with the keyboard.
- **Practice:** the list titles and the Next button wrapped nothing and cut the text off with "…"; they
  now wrap to show the whole title.
- Theory pages got their own About chip (they used to say "the course").

## Checks (docs/PAGES_V2_5.md section 6)

| check | result |
|---|---|
| `npm run build`, `npm run lint` | clean |
| `npm run check:lessons` | 9 files, 0 failed |
| unit tests (vitest) | 2,100 passed; scene golden 0 differences; complexity golden unchanged |
| e2e (playwright), incl. the new AI panel test | 192 passed |
| `check:one-screen`: every lesson step | 597 step × size runs, 0 failures |
| `check:one-screen`: playground (empty and after Run), practice (code and choice), 5 theory pages, My Notes at 1440 × 900 and 1280 × 720 | 20 runs, 0 failures |
| `check:scene-fit` | 199 steps, 1,964 beats, 0 problems |
| `check:overflow` (now also those pages, plus 375 × 812) | 1,086 page views, 0 failures |
| `check:layout` | 4,227 frames, 0 failures |
| `check:v24` | 9 passed |

**AI panel test** (`tests/e2e/ask.spec.ts`, with /api/ask mocked):
- `/` opens the panel on home, a lesson, practice, the playground, theory and My Notes, each with the
  right About chip.
- axe finds 0 serious problems with the panel open (the a11y test covers the pages with it closed).
- Hint only: a reply with a 4-line code block is replaced by the refusal; a 1-line hint is kept.
- The request carries only ids and the mode.
- Save to My Notes creates a note linked to Class 4, step 11.

## Screenshots (`design/compare-v2-5/phase115/`)
Pages: playground-empty, playground-run, practice-first-visit, practice-choice, practice-code,
theory-iteration, theory-tle, my-notes, lesson-hw1.
AI panel: ai-first-use, ai-explain, ai-hint, ai-quiz, ai-playground-explain.
Next to the design pictures: `vs-design/p29-*-vs-*.png` (pg, pr, th, nt, ai, pgai).

## Known differences from the design
- Playground: the Variables card shows one extra row under the values ("THIS ROW"), cut off at
  1440 × 900. Its card scrolls.
- The playground's KEY strip shortens long labels with "…" (the full text is in its tooltip).
- The AI panel covers the lesson's right column while it is open; the design shows the same overlay.
