# UI v3: a class reads top to bottom

Replaces the lesson-page layout of UI_V2_5.md (the one-screen grid: rail | stage | side column |
notebook tab). The scenes, their fit rules (UI_V2_5 section 4), the KEY strip, MathText and the
overflow rules are unchanged. Where they disagree, **this file wins**.

Why: Notebook AI's feedback. Too many things left and right; a new student could not tell which
class, chapter or step they were on, or what to do next.

## The path

Home → **Class page** (`#/class/:lessonId`) → a chapter's steps (`#/lesson/:lessonId/:n`, the
same global step numbers as before, so every old link, progress, note and practice link works).

- **Chapters** (`src/lib/chapters.ts`): one per section. The first section is the class's
  **Intro** when its title is "Today's content" or all its steps are agenda diagrams; the others
  are Chapter 1, 2, 3 … (`tests/chapters.test.ts` prints the table for every class).
- **Class page** (`src/pages/ClassPage.tsx`): ← All classes; Class N, the title, the first
  chapter's goal (only if the notes give one), "K chapters · M steps"; the Intro's notes word for
  word with "Open the intro"; one card per chapter with Start / Continue → / Review (from the
  progress); Finish the class, Practice, Next class.
- **M** (anywhere) opens the Class page of the lesson on screen, else of the current class.

## The lesson page (one column, max 920px, the page scrolls)

1. **Chapter bar** (sticky under the header on screens taller than 700px): ← Class N ·
   Chapter k · title · one dot per step of the chapter (✓ seen, the number on this one, ★ ⟳ ✎
   marks) · Step i of n. Phones: a thin progress line instead of the dots.
2. The step title, its intro and the section's Goal / Idea.
3. **1 Read and understand**: the notebook, open (`Notebook inline`): tag, Bookmark / Review /
   My notes, the notes word for word, callouts, complexity, Practise this, Read the theory. On a
   step with a question its Why shows in the Guess first card instead.
4. **Guess first** (steps with a `predict` question): the question card on the page
   (`QuestionPopup inline`). Play stays locked until it is answered (or Show me the answer);
   Watch it run ▶ scrolls to the animation and plays it.
5. **2 Watch it run and try it** (`See it` for a picture without frames):
   - Change the numbers on top of the scene card, joined to it; the run log only in the big view;
   - the scene card (narration, Play, ‹ beat ›, speed) at a fixed height
     (`clamp(460px, 100vh − header − 180px, 680px)`), so every scene fits as before;
   - **paused by default**: on the lesson page nothing autoplays (`StartPausedContext` in
     `useFrames`); Play, Restart and the keys still play. The home demo and the Playground keep
     their own rules;
   - Code | Variables under it (the live card on steps without code); Try it: edit & run;
   - **⤢ Pop out: big view**: the same block shown over the page (a CSS mode, `.is-popped`, not a
     new player: nothing remounts, so the beat, the numbers and the play state carry over both
     ways). Change the numbers on top, the scene left, Code and Variables right. `role="dialog"`,
     focus moves in and back to ⤢, Tab stays inside, Esc or Close closes. Phones: full screen.
6. Stuck on this step? Ask Notebook AI about it →
7. **Back / Next**: ← the previous step (or chapter); Next · Step k; on a chapter's last step a
   green "Last step of Chapter 1." line and **Next chapter**; Finish Class N on the last step.

Keys: Space play / pause, ← → beats, Shift + ← → steps, R restart, b bookmark, Shift + N my
notes, M the Class page, / Ask. The N key (notebook drawer) is gone: the notebook is always open.

Removed: the course rail and map card, the notebook tab and drawer, the question chip, the side
column, the one-screen rule (`check:one-screen` now checks only the other pages).

## Checks

- `npm run check:scene-fit`: every beat of every step, on the page **and** in the pop-out.
- `tests/e2e/lesson-flow.spec.ts`, `tests/e2e/class-page.spec.ts`, `tests/chapters.test.ts`.
