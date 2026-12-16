# Pages v2.5: Playground, Practice, Theory, My Notes and the AI helper

This gives the four other pages and the AI helper the same look and rules as the v2.5 lesson
screen (UI_V2_5.md): light paper theme, white cards, and **one screen with no page scroll** on
laptops (1280 × 720 and up). Each card scrolls inside itself if it has to. Where an earlier spec
disagrees, this file wins.

Pictures (how it must look) are in `design/screenshots-pages/`:
- `p29-pg.png`: Playground
- `p29-pgai.png`: Playground with the AI helper open
- `p29-pr.png`: Practice
- `p29-th.png`: Theory
- `p29-nt.png`: My Notes
- `p29-ai.png`: the AI helper's three moments

Sources for sizes and wording are in `design/pages/*.dc.html` (they need the design canvas; never
import them).

---

## 0. The header (every page)
- Logo, then nav on the right: **Lessons · Practice · Playground · Theory · My Notes** (the active
  one gets an `--ink-soft` pill), a divider, the moon (Night theme), and the **Ask Notebook AI**
  button (green tint, ✦ icon, `/` key hint). It is **the same on every page**: today the AI
  button is missing on Practice, Theory and My Notes.
- **Remove the Learn / Revise switch** and everything behind it: the global mode, its
  localStorage key (clear it once on load) and any code that only existed for it. The lesson
  page's own Scene/Notes switch, if any, stays.
- Keys: `/` opens the AI helper on every page. **My Notes moves from `n` to Shift + N**, because
  `N` now opens the lesson notebook (UI_V2_5 §3). Update the hints that mention the old key.

## 1. Playground (`design/screenshots-pages/p29-pg.png`)
Three columns under a title row.
- **Title row:** "Playground", the yellow chip "Your own experiments · not from the notes", then
  on the right "Load code from a lesson ▾" (a menu of every step with code, grouped by class), a
  C | C++ switch, and "Share link" (the code goes in the URL hash, nothing goes to a server).
- **Left (470px):** the editor card (file chip, Clear, Format, line numbers, syntax colours, the
  active line highlighted during a run), and its run bar: function picker, N chips (4 · 10 · 10³ ·
  10⁵, plus a custom value), and **▶ Run**. Under it, the dark **Output** card with tabs Output ·
  Errors (n) · Warnings (n) and "✓ ran in 0.002 s".
- **Middle:** the same scene card as lessons: bubble bar (narration from the interpreter trace,
  Play/Pause, `‹ beat ›`), the scene, KEY, and counter tiles. **The scene is picked from the
  code's shape**: one loop → loop-machine; two nested loops → nested-rows; a halving or doubling
  loop → halving rows; an array or vector read at a variable index → array-pointers (cells or bars
  with the index pointers, PROMPTS-PART30.md); function calls → call stack; anything else → the
  trace view, which still draws every array as cells and every variable as a box (a scene is never
  empty). The KEY says which ("picked by the code's shape: nested loops"). Big N (10³,
  10⁵): no animation, only counts.
- **Right (300px):** Variables (tiles + tested-now line) and **Complexity**: Time and Space chips
  (from the existing complexity analyser), "Iterations it really ran" bars for N = 10, 100, 1000
  (log-scale bars with the real counts), one sentence on the growth ("×10 in N → about ×100 in
  iterations: that is N²"), the **Will it TLE?** box for N = 10⁵ (red if > 10⁸, green
  otherwise, using the same verdict rule as the tray), and a green **✦ Explain my code** button
  that opens the AI helper with "About: Your code".

## 2. Practice (`p29-pr.png`)
Three columns, always on a question (there is no separate hub page any more: the first visit
opens the next unsolved question).
- **Left (290px):** "Practice · EXTRA", "12 of 69 solved" with a green bar, "2 to review" (red
  chip, = the review queue), and the filter chips Class ▾ · Levels ▾ · Types ▾. Under them, the
  **question list** of the chosen class: a type icon (# number, ƒ formula, ◉ choice, >_ output,
  {} code, ? think), the title, "level · type", and the status (✓ solved, ↻ to review, empty =
  not tried). The current question is `--ink-soft`.
- **Middle:** the question card. Header: `CLASS 3 · QUESTION 10 OF 11`, level chip, type chip,
  skills. Then the title and prompt (MathText), then the answer area for its type:
  - code: the editor and a Tests row (✓ 7 / 7 passed, + 30 random), **Run tests** and
    **Submit**, with one small card per test (N, ✓/✗, got vs expected on failure);
  - number / formula / output: one big input with a Check button;
  - choice: the v2.4 option cards;
  - think: a text box, then Show answer.
- **Right (300px):**
  - **Your code vs the target** (Time/Space, ✓ or "slower than target");
  - **Stuck? One step at a time:** the hints one by one, then "Show the solution", then
    "✦ Ask for a hint (no answer)", which opens the AI helper in Hint mode;
  - **Learn it again:** links to the linked steps and the theory page;
  - the dark **Next** button.

## 3. Theory (`p29-th.png`)
- **Left (270px):** "Theory", "One idea per page, built on the notes", a search box (titles and
  headings), and the pages **grouped by class** with reading time; the open one highlighted.
  "New pages appear here as more classes are added."
- **Middle:** the article (max 720px, scrolls inside the card): eyebrow `THEORY · CLASS 3 · 6 MIN
  READ`, title (32px), intro, a **From the notes** ruled card (Caveat, the mentor's real lines with
  their pages), then the page's sections. Every page has at least one **Try it** widget (for
  Iterations: a loop with a− a+ b− b+ buttons and the cells from 1 to 12 lighting up, plus the live
  count `b − a + 1`), **The rule** (green box), callouts (Watch out / Remember, marked Extra),
  and **Check yourself** (1–3 quick questions with the option cards).
- **Right (260px):** **On this page** (sections, with a dot for read / current / not yet, from the
  scroll position), **See it in the lessons** (the steps that use this idea, as cards), and
  **Practise this** (opens Practice filtered to the skill).
- Write a `Try it` widget for each existing theory page (iteration, constant-time, constraints,
  instructions-and-tle, space-complexity), using the scene engine where one fits (tray for TLE,
  memory cells for space).

## 4. My Notes (`p29-nt.png`)
Three columns, everything stays on this device (as now).
- **Left (240px):** "My Notes", **+ New note**, folders: All notes · Bookmarks · Review queue ·
  Highlights from steps (with counts), then Tags and By class chips, and the line "🔒 Saved only on
  this device. Export to keep a backup."
- **Middle:** search and sort, then **note cards**: `CLASS 4 · STEP 11` (green), when, title,
  first line, tags. The selected card has an `--ink` border.
- **Right (470px):** the editor: Write | Preview, "✓ Saved", ⋯ menu (Duplicate, Delete, Export
  this note). The **linked step** card (Open →), the **quoted line from the notes** (ruled card,
  when the note was made from a step line), the note body (Markdown with lists and bold), tags
  (+ tag). Footer: **↻ Review** (adds to the review queue), **✦ Quiz me** (opens the AI helper in
  Quiz mode about the linked step), "Export: Markdown · PDF".

## 5. Ask Notebook AI: the AI helper (`p29-ai.png`, `p29-pgai.png`)
One panel for the whole app: a card that slides in from the right (420px, under the header, over
the page, with a soft shadow). It opens with the header button, the `/` key, or the page buttons
(Explain my code, Ask for a hint, Quiz me). It closes with ✕ or Esc, and keeps the conversation
for the session.
- **Header:** ✦ icon, "Ask Notebook AI", "AI helper · not your mentor · can make mistakes", ✕.
- **About chip:** what the question is about ("Class 4 · Homework 1", "Your code · fun(int N)",
  "Practice · how many halvings?"), with ✕ to ask without context. On the right, what will be
  sent ("sends: step text + code").
- **First use** (once per browser): "Stuck? Ask in your own words.", a **What is sent** list
  (✓ your question and the step text / code you are on; ✗ your own notes, bookmarks and progress,
  never; ✗ your name), the yellow Gemini free-tier notice, **OK, start asking**, and "Use my own
  Gemini key instead (kept only in this browser)". This replaces today's long consent card.
- **Suggested questions** as chips at the top of an empty chat ("Explain this step simply", "Why
  log N here?", "Give me an example with N = 8"), made from the step.
- **Answers:** short paragraphs with **bold** key values (MathText), then **source chips**: the
  notes page it is based on (📓 Class 3 · halving loop, page 7) and, where useful, a link into the
  scene ("▶ Watch beats 2–6", which opens that step at that beat). Then Helpful? 👍 👎, Copy, and
  **Save to My Notes** (creates a note linked to the step). Follow-up chips under the answer.
- **Modes** (a segmented switch above the input): **Explain** (default), **Hint only** (never
  writes the full solution; numbered hints "HINT 1 OF 3" with Next hint / I got it ✓), and
  **Quiz me** (3 questions about the step, one at a time, with option cards). The input's
  placeholder follows the mode.
- **Footer line:** "Your own notes are never sent · Answers use Gemini (free tier)".
- **Security (unchanged rules):** the server key stays in Vercel env vars only; a BYOK key
  stays in localStorage and goes straight from the browser to Google, never to /api/ask; My
  Notes content is never sent. The system prompt keeps the mentor's notes as the source and
  says "not from the notes" when it goes beyond them.

## 6. Checks
- `check:one-screen` from Part 27 now also covers /playground, /practice (a code question, a
  choice question), /concepts/<each page> and /my at 1440 × 900 and 1280 × 720: no page scroll.
- `check:overflow` on the same pages.
- An AI panel test with a mocked /api/ask: it opens with `/` on every page, the About chip is
  right per page, Hint mode refuses to include a code block longer than 2 lines (a reply that
  breaks this is replaced by "I can only give hints in this mode"), and Save to My Notes creates
  a linked note.
- axe: 0 errors on every page, with the AI panel open and closed.
