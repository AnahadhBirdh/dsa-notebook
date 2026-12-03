# DSA Notebook — project guide for Claude Code

## What we are building

A free website that teaches Data Structures & Algorithms **exactly as our mentor taught it in class**.
Each class's handwritten notes become one interactive lesson: small steps, each with a diagram that
changes as the student clicks "Next".

The mentor (author of the notes) will review and use this app. So **faithfulness to the notes is the
most important requirement**, above visual polish.

Working name: **DSA Notebook** (may change; keep the name in one constant: `src/config.ts`).

## The golden rules (never break these)

1. **Lesson content lives only in `src/lessons/*.json`.** Never hard-code lesson text in components.
2. **Never edit, rewrite, summarize or "improve" the `notes` text in a lesson file.** It is the mentor's
   wording. Render it exactly. If something looks wrong, report it to me; do not fix it silently.
3. **Never invent lesson content** (examples, explanations, questions). Content comes from the lesson
   files, which are prepared separately and checked against the original notes.
4. **`extra` content must always be visibly labeled** as "Extra — not from class notes" with a distinct
   style, so a reader can never confuse it with the mentor's notes.
5. **Every step shows its source** (e.g. "Class 0 · page 2"), so the mentor can verify it.
6. Diagrams must draw **exactly the values in the lesson file** (same numbers, same labels, same order).
7. If a lesson file fails validation, the app must show a clear error for that lesson, not guess.

## Stack

- Backend: one Vercel serverless function (`api/ask.ts`) for the AI assistant; everything else is static.

- Vite + React 18 + TypeScript (strict mode)
- React Router with `HashRouter` (static hosting on Vercel, no server config)
- Plain CSS with CSS variables (one `src/styles/` folder); light and dark theme
- SVG for all diagrams (no canvas, no images, no chart libraries)
- `motion` (Framer Motion) for diagram transitions between steps
- `zod` to validate lesson files
- No backend. Progress is stored in `localStorage` (always wrapped in try/catch).

## Folder structure

```
src/
  config.ts              app name, constants
  lessons/               class-00.json, class-01.json ... (content, one file per class)
  types/lesson.ts        TypeScript types for the lesson format
  lib/lessonSchema.ts    zod schema (must match docs/LESSON_FORMAT.md)
  lib/loadLessons.ts     loads all lessons via import.meta.glob, validates, sorts by classNumber
  lib/progress.ts        localStorage progress helpers
  components/
    layout/              AppShell, Header, ThemeToggle
    lesson/              LessonPage, StepPanel, StepTimeline, NavButtons, SourceBadge, ExtraBox
    diagrams/            DiagramRenderer + one component per diagram type
    practice/            PracticeSection
  pages/                 HomePage, LessonPage, NotFound
  styles/                tokens.css, global.css, ...
docs/LESSON_FORMAT.md    the lesson file format (source of truth for the schema)
scripts/check-lessons.ts validates every lesson file from the command line
```

## Routes

- `#/` home: course roadmap + list of available lessons
- `#/lesson/:lessonId/:stepNumber` one step of a lesson (stepNumber starts at 1, counted across all
  sections in order). Every step has its own URL.
- `?review=1` on any lesson URL turns on **Review mode** (see below).

## Lesson page layout

- **Diagram panel** (large, left on desktop, top on mobile): renders `step.diagram`.
- **Step panel** (right on desktop, below on mobile), top to bottom:
  tag chip · title · `notes` lines · Extra box (if any) · source badge · Back / Next buttons.
- **Step timeline** (bottom of the diagram panel): steps grouped by section, current step highlighted,
  clickable.
- Keyboard: ← / → for previous / next step.
- End of lesson: Practice section (from `lesson.practice`), clearly labeled as Extra.

## Modes

- **Notes only** toggle (in the header): hides all `extra` content. For readers who want the class
  notes only.
- **Review mode** (`?review=1`): for the mentor. Shows source badges prominently, shows every
  `reviewFlag` as a yellow note, and shows an outline around content that came from `extra`.
  Normal readers never see review flags.

## Animated diagrams

Diagrams are how this app explains things better than paper. Rules:
- One shared animation engine (`useFrames` hook + `AnimationControls` bar) used by every animated
  type, as described in docs/LESSON_FORMAT.md ("Animation").
- Computed diagrams (`factor-scan`, `factor-pairs`) calculate their values with real code
  (`n % i`), never hard-coded, and must match the notes' examples (unit-test them).
- Motion explains, never decorates: move things the way the idea works (an item travels to its new
  place, a plate drops onto the top). Keep each transition 200–600 ms.
- Respect `prefers-reduced-motion` (no autoplay, show the last frame).
- Frames or values that are not from the notes are marked, as `extra` / `filledByExtra` say.

## The guide layer (intros + narration)

Students are beginners. Besides the mentor's notes, every step has a **guide layer**: the step's
`intro`, the narration box under each animated diagram, and the Variables panel on code steps.
- The guide explains what is happening and why, in plain words, frame by frame (docs/LESSON_FORMAT.md
  "Narration", "Narration templates", "Variables panel").
- It is never mixed up with the notes: one consistent "Guide" style (soft background, small compass
  icon), hidden in Notes only mode, outlined in Review mode.
- The step list shows step **names** (titles), grouped by section, not only numbers: a list on
  desktop, a "Step 9 of 24 · Example 3 ▾" dropdown on phones.

## AI assistant

The "Ask" assistant is specified in docs/AI_ASSISTANT.md. Rules:
- The Gemini API key exists only in server environment variables (`GEMINI_API_KEY`, `GEMINI_MODEL`),
  read by `api/ask.ts`. Never put it in `src/`, never log it, never commit `.env.local`.
- The server builds the lesson context itself from `src/lessons`; the browser sends only ids.
- The assistant is always labelled "AI helper · not your mentor · can make mistakes" and never
  presents its answers as the mentor's notes.
- If the AI is unavailable or out of free quota, fall back to "Search the notes"; never retry in a loop.

## Code playground

Specified in docs/PLAYGROUND.md. Rules:
- It runs student code with our own interpreter (src/playground/) in a Web Worker: no server, no
  external compiler, never `eval`.
- It is always labelled "Playground: your own experiments, not part of the notes"; editing it never
  changes a lesson's code.
- Code highlighting in lessons must follow the "Sync rule" in docs/LESSON_FORMAT.md: one frame = one
  code event, and line, Variables and narration always agree.

## Complexity analyzer

Specified in docs/COMPLEXITY.md. Non-negotiable:
- Never show a confident wrong complexity. Not sure → "Can't determine exactly" + what was measured.
- Follow the mentor's conventions: worst-case Big-O; auxiliary space (extra space) as the main SC, with
  int 4 B / long 8 B sizes and recursion = max stack depth.
- `tests/complexity-golden.json` must pass with 0 wrong verdicts; every lesson code step with a
  `complexity` target is part of it.
- Check correctness against the notes' code before comparing speed.

## My Notes, bookmarks & review

Specified in docs/MY_NOTES.md. Students' own notes live only in their browser (versioned
localStorage, keyed by step **id**), are rendered as safe Markdown, always look clearly different
from the mentor's notes and the guide ("Your notes" style), and can be exported / backed up. Never
send them to a server.

## Design direction

Our own identity, inspired by the **mentor's notebook**: warm off-white paper background with faint
ruled lines, ink colors taken from the notes (purple for headings, blue for body, green for results),
and a **green highlighter** effect for highlights (the mentor highlights answers in green).
Clean sans-serif for UI (Inter or system font). Diagrams: flat SVG with soft shadows, rounded shapes.
Do **not** copy any other site's layout details, logos or isometric style.
Must work well on a phone (most students study on phones).
Accessible: real buttons, focus styles, `aria-live` on step change, color is never the only signal.

## Commands

- `npm run dev` start dev server
- `npm run build` type-check and build
- `npm run check:lessons` validate all lesson files against the schema
- `npm run lint` lint

## How to work on this project

- Make small changes, then run `npm run build` and `npm run check:lessons` before saying you are done.
- When adding a new diagram type: update `docs/LESSON_FORMAT.md`, `src/types/lesson.ts`,
  `src/lib/lessonSchema.ts`, and `DiagramRenderer` together, in the same change.
- Unknown diagram type in a lesson → render a visible placeholder box naming the type, never crash.
- Keep components small and typed. No `any`.
- Explain what you changed and why in plain language at the end of each task (the developer is a
  student learning from this project).
