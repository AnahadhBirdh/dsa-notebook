# Build plan, part 9: My Notes, Bookmarks & Review

Independent of Parts 7-8: you can build it any time (before or after them). Phase 36's "Save from
Satya AI" needs Part 6; skip that bullet if the AI isn't built yet.

Unzip this kit into `dsa-notebook` (adds `docs/MY_NOTES.md`, updates `CLAUDE.md`, adds this file).
Commit: `git add -A && git commit -m "Spec: my notes, bookmarks, review"`

---

## Phase 34: storage + bookmarks + review marks

```
Read CLAUDE.md and docs/MY_NOTES.md.
1. Build src/user/store.ts: the versioned localStorage store exactly as specified (keyed by
   "{lessonId}/{stepId}", never step numbers), with a React context/hook, try/catch everywhere,
   storage-full handling, and pure helpers for the review schedule (1 → 3 → 7 → 14 → 30 days;
   "Still unclear" → 1 day). Unit tests for the schedule, for keys surviving a lesson's step numbers
   changing, and for import merge (newer updatedAt wins, nothing deleted).
2. Step header: ☆ Bookmark and ⟳ Review (Revise later / I have a doubt / Important for exams /
   Remove) buttons; markers ★ ⟳ ✎ in the step list; keyboard "b".
3. Header link "My Notes" with a badge for reviews due today; the #/my page with the Bookmarks and
   Review tabs (due today, coming up, all; Open step / Reviewed ✓ / Still unclear).
Run build, lint, test.
```

**Check yourself**
- Bookmark 2 steps and mark 1 for review → they appear on #/my; reload, still there.
- Press "Reviewed ✓" → the next date is 3 days later.

---

## Phase 35: notes on every step

```
Build the per-step notes from docs/MY_NOTES.md: the "✎ My notes" drawer (side panel on desktop,
bottom sheet on phones), the small Markdown editor with toolbar (bold, italic, lists, inline code,
code block, checkbox), safe rendering (no raw HTML), tags with suggestions, auto-save with "Saved ✓",
delete with confirm + 5-second Undo, the "Your notes" visual style (clearly different from the
mentor's notes and the guide), keyboard "n", and the Notes tab on #/my (grouped in course order,
search, tag filter, sort, "+ New page" for free notes, "Notes whose step was removed").
Run build, lint, test.
```

**Check yourself**
- Write a note on Class 1 step 20 with a code block and a tag → it shows on #/my under Class 1 → search finds it.
- Type fast, then switch steps immediately → nothing is lost.

---

## Phase 36: saving quotes, export and backup

```
From docs/MY_NOTES.md:
1. "Add to my notes" chip on text selection in the mentor's notes, guide narration and code (next to
   "Ask Satya AI about this" if it exists), saving a Quote with its source and a link back.
2. "Save to my notes" under each Satya AI answer (labelled "AI answer: may contain mistakes"), and
   "Ask Satya AI" on review items with reason "I have a doubt" (skip both if the AI isn't built yet).
3. The Export tab: Markdown download (grouped by class, with quotes and links), a print stylesheet
   for "Print / save as PDF", JSON export/import with the merge rule, and the "Back up your notes?"
   banner after 10 changes since the last backup.
Run build, lint, test.
```

**Check yourself**
- Select a line of the mentor's notes → "Add to my notes" → it appears as a quote with "From the notes · Class X · step Y".
- Export backup → clear site data in the browser → Import → everything is back.
- Print → a clean notebook-style PDF.

Commit, push, wait for **Ready**, send me the link.
