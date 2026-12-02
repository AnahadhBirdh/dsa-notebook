# Build plan: prompts for Claude Code in VS Code

How to use this file:
- Do the phases **in order**. Paste one prompt, wait until Claude Code finishes, then do the
  **"Check yourself"** list in your browser before moving on.
- If a check fails, tell Claude Code exactly what you saw (screenshot or error text) and ask it to fix
  that one thing. Don't start the next phase on a broken build.
- After each phase that works, commit: `git add -A && git commit -m "Phase N: ..."`.
  If something breaks badly later, you can always go back.
- Claude Code reads `CLAUDE.md` automatically, so the prompts stay short.

---

## Phase 0: Set up the folder (you do this, no prompt)

1. Create a folder `dsa-notebook` and open it in VS Code.
2. Unzip `dsa-notebook-starter-kit.zip` into it. The files are already in the right places:
   `CLAUDE.md`, `PROMPTS.md`, `docs/LESSON_FORMAT.md`, `src/lessons/class-00.json`
3. In the terminal: `git init`
4. Make sure Node 20+ is installed: `node -v`

**What you're learning:** a project starts with clear rules (`CLAUDE.md`) and a data contract
(`LESSON_FORMAT.md`) *before* any code. Everything else is built around them.

---

## Phase 1: Scaffold, types and validation

```
Read CLAUDE.md and docs/LESSON_FORMAT.md first.

Set up the project in this folder (keep the existing files):
1. Vite + React + TypeScript (strict), with React Router (HashRouter), motion, and zod.
   Add npm scripts: dev, build, lint, check:lessons.
2. Create src/types/lesson.ts with TypeScript types exactly matching docs/LESSON_FORMAT.md.
3. Create src/lib/lessonSchema.ts: a zod schema for the same format, strict (unknown keys are errors),
   including every rule in the "Validation rules" section.
4. Create scripts/check-lessons.ts (run with tsx) that validates every file in src/lessons and prints
   a clear pass/fail per file with the exact path of any error.
5. Create src/lib/loadLessons.ts that loads all lesson files with import.meta.glob, validates them,
   sorts by classNumber, and returns valid lessons plus a list of invalid files with their errors.

Do not build any UI yet beyond the default page. Run npm run build and npm run check:lessons and show
me the output. Then explain, in simple words, what each new file does.
```

**Check yourself**
- `npm run check:lessons` → `class-00.json` passes.
- Open `src/lessons/class-00.json`, change one `"page": 2` to `"page": 99`, run the check again → it
  must FAIL and name the step. Undo the change.

**What you're learning:** types vs. runtime validation. TypeScript checks your code; zod checks *data*
coming from files, which TypeScript can't see.

---

## Phase 2: App shell, theme and home page

```
Build the app shell and home page, following the "Design direction" in CLAUDE.md:
1. src/styles/tokens.css with CSS variables for both light and dark themes: paper background with
   faint ruled lines, ink purple / blue / green, green highlighter color, spacing and radius scale.
2. AppShell with a header: app name from src/config.ts, a "Notes only" toggle (store in localStorage,
   provide it via React context), and a light/dark theme toggle (respect system preference first).
3. HomePage: a short intro line, then the course roadmap taken from the module-map diagram of the
   lesson with classNumber 0 (do not hard-code the topics), then a list of available lessons
   ("Class 0 · Prime Numbers Count & Course Intro", step count), each linking to step 1.
   If any lesson file is invalid, show it in the list with a red "invalid lesson file" label.
4. A NotFound page.
Make it responsive (phone first). Run the build and explain what you did.
```

**Check yourself**
- Home page shows DSA 1 and DSA 2 topics exactly as in the mentor's notes (page 5).
- Theme toggle works; refresh keeps the theme. Looks good at phone width (DevTools → device toolbar).

---

## Phase 3: Lesson page, steps and navigation (no diagrams yet)

```
Build the lesson page at #/lesson/:lessonId/:stepNumber as described in CLAUDE.md ("Lesson page
layout"). For now the diagram panel shows only a placeholder box with the diagram type name.
1. Flatten sections into one ordered step list; stepNumber is 1-based across all sections.
2. StepPanel: tag chip, title, notes lines rendered verbatim (one line each, keep "→" and symbols),
   ExtraBox for extra (label: "Extra — not from class notes", distinct style), SourceBadge
   ("Class 0 · page 2"), Back / Next buttons.
3. StepTimeline: steps grouped by section titles, current step highlighted, click to jump.
4. Keyboard ← / → navigation; aria-live announcement of the step title on change.
5. "Notes only" mode hides every ExtraBox.
6. Invalid step number → redirect to step 1. Unknown lesson → NotFound.
Explain the routing and how the step list is built.
```

**Check yourself**
- Click through all 22 steps of Class 0. Compare 3 random steps with the PDF pages: same text?
- Extras are clearly labeled; "Notes only" hides them all.
- Refresh on step 14 stays on step 14 (URL per step).

---

## Phase 4: Diagram engine, part 1

```
Build src/components/diagrams/DiagramRenderer.tsx that switches on diagram.type, plus these
diagram components (SVG, following docs/LESSON_FORMAT.md exactly): agenda, poll, factor-columns.
- poll: reads the step's interaction. For "poll", let the reader choose (save choice in localStorage
  per lesson). For "poll-reveal", show the correct answer highlighted green and what the reader chose.
- factor-columns: columns side by side, the highlight value marked with a green highlighter stroke
  across all columns, result badge, crossOut support, and an empty-columns placeholder.
- Unknown types keep the visible placeholder.
Animate changes between steps with motion (factors appearing one by one is nice; keep it under 600ms
and respect prefers-reduced-motion). The SVG must scale to the panel width.
Explain how the renderer decides what to draw.
```

**Check yourself**
- gcd steps: numbers match page 2 exactly; 10 and 6 highlighted; the four "gcd = 1" examples
  highlight 1.
- Answer the poll on "How many primes are there?", then go to the last proof step → your choice and
  the correct answer are shown.

---

## Phase 5: Diagram engine, part 2

```
Add the remaining diagram types: number-line, module-map, timeline (see docs/LESSON_FORMAT.md).
number-line needs: token kinds (prime / marker / gap / plain), highlighted items, highlightRange band,
pairs with pairLabel, curved arrow with label, and a red verdict stamp.
Animate between consecutive proof steps so items that stay in place don't jump (key items by label).
Check the whole Class 0 lesson renders with no placeholders left. Explain the SVG layout math you used.
```

**Check yourself**
- Proof steps (page 4): P1…PN band, X and Y, the pair "gcd(X, Y) = 1", Case 1 with Y highlighted,
  Case 2 with Ph and the arrow, "Contradiction" stamps.
- No grey placeholder boxes anywhere in Class 0.

---

## Phase 6: Review mode, progress and practice

```
1. Review mode (?review=1) as described in CLAUDE.md: prominent source badges, reviewFlag notes in
   yellow, outlines on extra content and on diagrams with filledByExtra. Add a small "Review mode"
   banner with a link to turn it off.
2. Progress: mark a step as seen when visited; lesson complete when the last step is reached. Show
   progress on the home page lesson list and a progress bar on the lesson page. localStorage, wrapped
   in try/catch.
3. PracticeSection after the last step: labeled with practice.label and practice.note, questions
   grouped by level, answers hidden behind "Show answer".
Explain how Review mode is different from Notes only mode.
```

**Check yourself**
- `#/lesson/class-00/19?review=1` shows the yellow review flag about the mentor's details.
- Practice answers stay hidden until clicked.

---

## Phase 7: Polish, test, deploy

```
1. Go through the app at 375px, 768px and desktop widths and fix layout problems.
2. Check accessibility: keyboard-only use, focus styles, contrast in both themes, alt text / titles
   on SVGs.
3. Add a small footer: "Content from class notes by our mentor. Extras are marked." (name to be
   confirmed later, keep it in src/config.ts).
4. Make sure npm run build, npm run lint and npm run check:lessons all pass.
5. Tell me exactly how to deploy to Vercel from GitHub, step by step.
```

Then push to GitHub and deploy on Vercel. **Show the link to your mentor** together with the review
link `…/#/lesson/class-00/1?review=1`.

---

## After approval: adding each new class

1. In the claude.ai Project chat, ask: **"Make the lesson file for Class N."** You'll get `class-NN.json`
   built from the original notes.
2. Put it in `src/lessons/` and run `npm run check:lessons`.
3. If the file uses a diagram type the app doesn't have yet, paste the prompt that comes with it
   (it will say "New diagram type: …"). Otherwise it just appears in the app.
4. Commit, push, and Vercel redeploys automatically.
