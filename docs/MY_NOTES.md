# My Notes, Bookmarks & Review (spec)

Students keep their **own notes** on any step, **bookmark** steps, and **mark steps for review** with
reminders, so they can revise later from one place.

Their notes are always visibly different from the mentor's notes and from the guide: a **"Your notes"**
style (handwriting-blue ink on a sticky-note yellow card, pencil icon). Nothing a student writes is
ever shown as part of the lesson.

## Storage (v1: on this device, free, works offline)

- Everything is stored in the browser (`localStorage`, key `dsa-notebook:user:v1`, always try/catch),
  as one JSON object with a `version` field so it can be migrated later:
  ```
  { version: 1,
    notes:     Note[],
    marks:     { [stepKey]: Mark },
    settings:  { lastBackupAt?: string } }
  ```
- `stepKey` = `"{lessonId}/{stepId}"` (e.g. `"class-01/opt-6"`). Use the step **id**, never the step
  number: numbers change when lessons are updated, ids don't. If a step id no longer exists, keep the
  note and show it under "Notes whose step was removed".
- `Note`: `{ id, stepKey?: string (none = a free page), title?: string, body: string (Markdown subset),
  quotes: Quote[], tags: string[], createdAt, updatedAt }`
- `Quote`: `{ text: string, from: "notes" | "code" | "guide" | "ai", stepKey: string }`: something the
  student saved from the lesson or from Notebook AI, kept with where it came from.
- `Mark`: `{ bookmarked: boolean, review?: { reason: "revise" | "doubt" | "important", due: string
  (date), intervalDays: number, history: string[] (dates reviewed) } }`
- Saving: auto-save 500 ms after typing stops; "Saved ✓" indicator; never lose text on navigation.
- **Backups** (because browser storage can be cleared): "Export backup" downloads a `.json` file;
  "Import backup" merges it back (newer `updatedAt` wins per note; nothing deleted). After 10 new or
  changed notes since the last backup, show a gentle banner: "Back up your notes?".
- A clear line in the My Notes page: "Your notes are saved only in this browser on this device."
- Storage full → explain and suggest export; never crash.

## On every step

- In the step header, two icon buttons with labels on hover/long-press:
  - **☆ Bookmark** (toggles ★)
  - **⟳ Review**: a small menu: "Revise later", "I have a doubt", "Important for exams"; and
    "Remove from review"
- A **"✎ My notes"** button opens a notes drawer for this step (side panel on desktop, bottom sheet on
  phones), showing this step's notes (newest first) and an editor:
  - a simple editor with a toolbar: bold, italic, bullet list, numbered list, inline code, code block,
    checkbox; Markdown underneath; preview by default after saving
  - tags (type and press Enter; suggestions from tags already used)
  - "Delete" asks to confirm and offers Undo for 5 seconds
- **Save from the lesson:** select text in the mentor's notes, the guide narration or the code →
  a floating chip **"Add to my notes"** (next to "Ask Notebook AI about this") saves it as a Quote in this
  step's note (creating the note if needed). Quotes show their source ("From the notes · Class 1 ·
  step 20") and link back.
- **Save from Notebook AI:** each AI answer gets "Save to my notes", stored as a Quote with `from: "ai"`
  and labelled "AI answer: may contain mistakes".
- The step list (timeline / dropdown) shows small markers: ★ bookmarked, ⟳ in review, ✎ has notes.

## The "My Notes" page (`#/my`, link "My Notes" in the header with a badge for reviews due today)

Tabs:
1. **Notes**: all notes grouped by lesson and step (in course order), then free pages. Search box
   (title, body, quotes, tags), tag filter chips, sort (course order / last edited). Each note shows
   its step name with a link "Open step". "+ New page" creates a free note (not tied to a step).
2. **Bookmarks**: bookmarked steps grouped by lesson, each with title, intro line and "Open".
3. **Review**: the review queue:
   - "Due today" first (count in the header badge), then "Coming up" (with dates), then all.
   - Each item: step name, reason chip (Revise / Doubt / Important), the student's notes for it, and
     buttons **"Open step"**, **"Reviewed ✓"**, **"Still unclear"**.
   - Spacing (simple and predictable): new review → due tomorrow. "Reviewed ✓" → next interval in the
     sequence 1 → 3 → 7 → 14 → 30 days (after 30 it stays 30). "Still unclear" → back to 1 day.
   - Reason "I have a doubt" also offers "Ask Notebook AI" with the step as context.
4. **Export**: "Download my notes as Markdown" (one file, grouped by class, with quotes and links),
   "Print / save as PDF" (a clean print stylesheet: notebook look, one class per page), and the JSON
   backup/import.

## Rules

- Student content is rendered as safe Markdown only (no raw HTML), like AI answers.
- Notes only mode hides the guide, not the student's own notes (they are theirs).
- Review mode (mentor) never shows a student's notes.
- Keyboard: `n` opens My notes for the current step, `b` toggles bookmark (only when not typing).
- Works offline. Nothing is sent to any server.

## Later (v2, optional): sync across devices

If students ask to use the same notes on phone and laptop, add sign-in and sync with a free hosted
database (e.g. Supabase free tier with Google sign-in and row-level security so each student only
sees their own rows). The local data model above is designed to sync later without changes
(ids + `updatedAt` per note). Not part of v1.
