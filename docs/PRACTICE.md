# Practice section (spec)

A separate place to **practise** what the lessons teach: questions of several kinds, each showing
**which lesson steps it is based on** (so a student knows exactly what to study first), with a code
editor and an automatic judge for coding questions, hints, solutions, progress and review.

Everything in Practice is **written for this app, not from the class notes**. It is always labelled
**"Practice: written for this app, not from the class notes"** in the Extra style. The mentor's notes
stay in the lessons; Practice only links to them.

## Where it appears

- Header link **"🎯 Practice"** next to Playground and My Notes → `#/practice`.
- End of every lesson: the old inline practice list is replaced by a card
  **"Practice this class: 8 questions (2 code)"** with the first 3 question titles, and a button
  "Start practising →" (`#/practice?class=class-04`). When `src/practice/{lessonId}.json` exists,
  the lesson's own `practice` block is not shown (it is kept in the file only for compatibility).
- In a lesson step: a small chip **"Practise this: 2 questions"** under the source chip, when any
  practice question lists that step in its `topics`. It opens the practice list filtered to those
  questions.

## Pages

### `#/practice` (home)
- Top: overall progress ("23 of 59 solved"), a **streak** ("3 days in a row", days with at least
  one correct answer), and three buttons:
  - **Continue**: the next unsolved question in class order.
  - **Quick 5**: 5 random unsolved questions from classes the student has opened (by lesson progress),
    mixed kinds.
  - **Review mistakes**: questions answered wrong that are due for review (see Progress).
- **By class**: one card per class with a progress bar (solved / total) and the number of code
  questions; tapping opens the list for that class.
- **Weak topics**: the 3 skills (`skills` tags) with the most wrong answers, each with the lesson
  steps to revise (the steps listed in those questions' `topics`) and "Practise this skill".
- **List** (below, or when filtered): filters for class, level (easy / medium / hard / thinking), kind
  (MCQ, number, formula, output, code, think), skill, status (new / solved / wrong / bookmarked),
  and a search box (title + prompt). Each row: title, class, level chip, kind icon, status dot.
  Filters live in the URL (`?class=…&kind=code&status=new`) so links can be shared.

### `#/practice/:id` (one question)
Layout like a lesson step: question on the left, answer area on the right (one column on phones).
- Title, level chip, kind chip, and the Extra label.
- **"Based on" box** (the most important part): one chip per entry in `topics`, e.g.
  "Class 1 › Iterations: √N", linking to that step. Opening one shows the step in a **side drawer**
  (the real lesson step: notes, diagram with its animation, code) with "Open full lesson" and
  "Back to the question", so the student never loses the question. A chip has a ✓ when the student
  has already seen that step (lesson progress), and a soft "not studied yet" note when not.
- Prompt (Markdown: **bold**, `code`, line breaks), and for `output` questions the code to read.
- **Hints**: "Show hint 1 of 3" reveals one at a time. The number of hints used is saved.
- **Answer area** by kind (below).
- **Solution**: hidden until the student answers correctly, has 2 wrong tries, or presses
  "Show solution" (a confirm step: "Try a hint first?"). For code questions it shows the explanation
  and the reference code (read-only, with "Open in Playground").
- Buttons: Bookmark ⭐, My notes ✎ (notes saved under `practice/{id}`, same store as lesson notes),
  "Ask Notebook AI for a hint" (see AI), Previous / Next question in the current list.

### `#/practice/problems` (the batch's problem sheet)
- Every class of both semesters with its **classwork / homework problem names**, from
  `src/data/practice-registry.json` (schema version 2 or 3; types in `src/types/registry.ts`, checked by
  `src/lib/registry.ts`). Linked from the Practice page ("Problem sheet: classwork & homework →").
- Two tabs: **Prev Sem (Class 0–65)** (66 classes) and **This Sem** (44 classes and growing). The
  tab is in the URL (`?sem=curr`; Prev Sem is the default).
- Each class is a row that opens to its problems: a **Done ✓** box, CW / HW badge, name, site and
  difficulty. Classes with no problems are greyed out and can't be opened.
- **Links (schema version 3):** each problem's `url` (an https link from the sheet's hyperlinks). The
  name links to it with a small ↗ (new tab, `rel="noopener noreferrer"`); the site chip opens the
  same link. No `url` → the name is plain text. The site is the sheet's `platform`, or else the
  link's host (geeksforgeeks.org, leetcode.com, interviewbit.com, hackerrank.com).
- **Done ✓** comes from the progress store (`src/progress/store.ts`, localStorage `dsa-progress-v1`,
  see "Progress store" below). Ticking marks the problem done today (how "self"); un-ticking asks
  "Undo? This removes it from your streak." first. Clicking a link never toggles Done.
- Names, titles and labels are shown exactly as in the file, nothing added (duplicates included).
- **The site is the link's** (Phase 128): `platformOf` reads the link's host first and the sheet's
  `platform` field only when the link has no known site. Three 25B rows name one site and link to
  another (Class 29 "Sum of Subarray Ranges": gfg → LeetCode link; Class 40 "Count Odd Factors" and
  This Sem Class 30 "Merge k Sorted Arrays": leetcode → GFG links).
  Labelled "not from the class notes".
- The file must pass the schema and its totals (`batches[].classCount`, `totalClasses`,
  `classesWithProblems`, `totalProblems`, `problemsWithUrl`, `seqInBatch`, `batchLabel`) must agree with its classes;
  otherwise the page shows the errors instead of the list.

### Progress store (`src/progress/store.ts`, PROMPTS-PART33.md Phase 120)
- The single source of truth for problem-sheet progress, only in this browser: localStorage
  `dsa-progress-v1` = `{ version: 1, solved: { [problemKey]: { doneAt, day, how } }, leetcodeUsername? }`.
  keyed by the problem's **canonicalId** (Phase 124) = `${platform}:${slug}`, slug = the path segment
  after `/problems/` (HackerRank: `/challenges/`) in its link, lowercase, no "/1" or trailing slash
  (no usable link: `${platform}:${slugify(name)}`). A problem listed in several classes is ONE solve:
  ✓ in every class row that lists it, counted once in every total. Phase 120–123 row keys
  (`${class.id}::${slugify(name)}`) are migrated on load and on import; duplicates merge (earliest
  `doneAt`, strongest `how`: leetcode / gfg > gfg-import > self). `day` is the **local** date ("YYYY-MM-DD"),
  null for `how: "gfg-import"` (solved before the app knew: counted, but not on the streak or heatmap).
- A solve's first `doneAt` is never overwritten. Counts use only keys the registry still has.
- Streak: consecutive days with ≥ 1 solve ending today **or yesterday** (so it isn't 0 in the
  morning). Max streak, active days and the last 365 days' activity come from the same `day`s.
- Export / import: the JSON above; import checks the shape, drops bad entries and merges, keeping
  the earliest `doneAt` per key.
- Migration (once, on first load): Phase 119's `dsa-notebook:problem-sheet-done:v1` list and any
  `problem-done-*` keys become `how: "self"` entries dated today, and the old keys are deleted.

### Progress per account (`src/progress/store.ts`, PROMPTS-PART35.md Phase 127)
- Progress belongs to the usernames: each account (GFG + LeetCode usernames, lowercased, "" when
  blank) has its own store `dsa-progress-v1::<gfg>|<leetcode>`; the active one is in
  `dsa-progress-active`. **Save** with other usernames switches to that account's store (created
  empty if new) and runs a full sync at once; the same usernames in another case stay one account.
  A sync that started for one account and finishes after a switch is dropped.
- Manual ticks (`self`) stay with the account they were made in; export / import work on the open
  account.
- Migration: the single `dsa-progress-v1` of Phases 120–126 becomes the account of its usernames;
  its auto-detected entries are dropped (the next sync finds them again), manual ticks kept.
- Under the buttons: "Synced as anahadh · AnahadhBirdh — 23:10" (local time, `syncedAt` in the
  account's store, also the 10-minute limit), and "Reset auto-detected for this account" (asks
  first, clears GFG / LeetCode entries, resyncs).

### Auto-detect solved problems (`src/progress/sync.ts`, PROMPTS-PART33.md Phase 121)
- Settings on My Progress (`#/practice/progress`): **GeeksforGeeks username** and **LeetCode username**
  (stored in `dsa-progress-v1` only; `/^[A-Za-z0-9_.-]{1,40}$/`), **Save** and **Sync now**.
- Two serverless functions (no secrets, usernames never logged, 502 + a short message on any error):
  - `GET /api/gfg-solved?u=` → `[{ slug }]`, from GFG's own practice API (the request the public
    profile page makes: `POST practiceapi.geeksforgeeks.org/api/v1/user/problems/submissions/`).
    `Cache-Control: s-maxage=600`.
  - `GET /api/leetcode-recent?u=` → `[{ slug, timestamp }]`, LeetCode's public GraphQL
    `recentAcSubmissionList(username, limit: 20)`. `Cache-Control: s-maxage=300`.
- Matching: a problem's link `geeksforgeeks.org/problems/<slug>/…` or `leetcode.com/problems/<slug>/…`
  (lowercase, no trailing slash, "/1", query). A link in several classes marks every one.
  GFG (Phase 128): both sides are normalised the same way (`gfgSlug` for links,
  `normalizeGfgSlug` for the solved list): any GFG host (geeksforgeeks.org, www., practice.), the
  segment after `/problems/`, lowercase, no "/0" "/1", trailing slash, query or hash. The solved list
  is one answer with every difficulty group (School, Basic, Easy, Medium, Hard); there are no pages.
  In dev builds the console lists sheet GFG links without a `/problems/` slug and solved slugs that
  differ from a sheet slug only by trailing digits (`gfgMatchReport`). Checked with a real account
  (141 GFG solves, 121 on the sheet): 121 matched before and after, no near misses, every sheet GFG
  link has a slug.
- When: on app open and on opening My Progress, at most once every 10 minutes (the account's
  `syncedAt`); Sync now and Save always run. The sync code loads only when a username is
  saved.
- Dates: LeetCode = the local date of the submission. GFG gives no dates: the **first** sync for a
  username imports what's solved as `gfg-import` (no day: counted, not on the streak / heatmap);
  later syncs date new GFG solves today (`gfg`). An earlier `doneAt` is never overwritten.
- Toast after a sync: "🔥 2 new problems detected — streak 6 days"; a site that fails:
  "Couldn't reach GeeksforGeeks right now" (its old data is kept; nothing retries in a loop).
- The sheet: each row shows **✓ GFG / ✓ LeetCode / ✓ self** or an empty circle; class headers show
  "3/5 done" and a thin bar. Manual ticks: GFG none (always detected); LeetCode "I solved this
  before" (only the last 20 accepted are visible); other sites "Mark done". A manual tick asks "Did
  you get it Accepted?" first (`self`); only `self` ticks can be undone (asks first).

### Activity calendars (`src/progress/calendar.ts`, PROMPTS-PART34.md Phase 125)
- The heatmap, current / max streak and active days come from the sites' own activity (real dates),
  not only from sheet solves:
  - `GET /api/gfg-calendar?u=&year=` → `{ "YYYY-MM-DD": count }`: GFG's submissions endpoint with
    `requestType: "getYearwiseUserSubmissions"` (what the profile's "N Submissions in Year" heatmap
    uses). The app asks for this year and last year.
  - `GET /api/leetcode-calendar?u=` → `{ days: { "YYYY-MM-DD": count }, totalSolved }` for this year and last year:
    `matchedUser(username) { userCalendar(year) { submissionCalendar } }`. Its keys are the start of
    a day in **UTC** (LeetCode's own day buckets), so each becomes that UTC date; converting to local
    time would move every day back by one west of UTC.
  - `/api/gfg-solved` also returns each solve's `date` (GFG's `user_subtime`), so GFG solves are
    dated (`how: "gfg"`) instead of the undated first-sync import whenever GFG gives a date.
- Per day: GFG count + LeetCode count + problems ticked here (`self`). A site with no calendar (no
  username, never fetched) falls back to its dated solves, so nothing disappears. A calendar saved
  for another username is ignored.
- Cached in localStorage `dsa-progress-calendar-v1`, refreshed with the 10-minute sync; a site that
  fails keeps its last good calendar.
- Heatmap title: "N submissions in the past year", with an ⓘ tooltip "Activity from GeeksforGeeks
  + LeetCode + problems you ticked here.".

### How your count is made (PROMPTS-PART35.md, Phase 129)
- Under the page title: "This counts problems from the 25B problem sheet only, so it can differ
  from other sites' totals."
- A card under the solved ring, from `countBreakdown` (per site by the link's host, from the
  registry, never hard-coded; today 272 GFG, 212 LeetCode, 20 InterviewBit / HackerRank):
  - GeeksforGeeks: "detected X of 272 sheet problems ✓ (full history)" (+ ticked by you).
  - LeetCode: "detected Y of 212 sheet problems", "⚠ LeetCode only shares your last 20 accepted
    submissions, so older solves can't be seen.", **Tick older LeetCode solves**, and the profile's
    own total: "Your LeetCode profile says N solved in total (all problems, not just this sheet)."
    (`submitStatsGlobal.acSubmissionNum` "All", returned by `/api/leetcode-calendar` as
    `{ days, totalSolved }`).
  - InterviewBit / HackerRank: "Z of 20 — tick them yourself."
- **Tick older LeetCode solves**: a dialog listing only the sheet's LeetCode problems not solved yet,
  grouped by class, with a search box and "Mark selected as solved" (how `self`): a one-time
  catch-up; after it LeetCode is detected for you.
- The sync toast leaves out "streak N days" when the streak is 0.

### My Progress (`#/practice/progress`, PROMPTS-PART33.md Phase 122)
- Linked from the Practice page header ("My Progress →") and the Problem sheet. Two columns on
  desktop (≥ 960 px), stacked on phones. Numbers come from `src/progress/stats.ts` (pure, tested).
- **Left:** "You" card: optional display name (local), **Solved X / 504** (unique problems by
  canonicalId: the sheet has 528 rows; the unique total is logged once in the browser console), Current streak
  🔥, Max streak, Active days, Problems this week (Monday to today), Export / Import progress (JSON
  file; import merges) with "Progress is saved in this browser. Export it to move devices.". Then
  the GFG / LeetCode settings (Phase 121).
- **Right:** a ring with the % solved ("X solved") and Easy / Med. / Hard tiles (a/b, totals from the
  registry); the heatmap "N submissions in the past year" (Phase 126: 7 rows Sun..Sat, one column per
  week from the week containing today − 364 days to the week containing today, CSS grid with
  `grid-auto-flow: column`; days outside that range not drawn; cell = clamp(8px, card width / weeks,
  14px) via container query units; shades 0 / 1 / 2–3 / 4–5 / 6+; today outlined inside its cell
  (inset box-shadow); one month label at the column whose week holds the 1st, skipped when < 3
  columns after the previous; hover or tap → "3 submissions on 7 Dec 2026", nothing otherwise;
  legend right-aligned under the grid; a narrow card scrolls sideways, starting at the right); badges, computed
  each time and never stored (First Solve; 3 / 7 / 30 / 100-day streak; 10 / 50 / 100 / 250 solved;
  Class complete ×N), locked ones greyed with the requirement; tabs **Recent** (last 20: name,
  class, site, "2 h ago", "✓ LeetCode-verified" for LeetCode-detected solves) and **By class**
  (done / total bar for every class, Prev Sem / This Sem).
- Nothing solved: "Nothing solved yet" + "Go to Problem sheet" (the settings stay, to bring in
  GFG / LeetCode solves).

## Question kinds and how they are checked

| kind | The student… | Checked by |
|---|---|---|
| `mcq` | picks one option | `correct` index; wrong option turns red, right one green |
| `numeric` | types a number | equals `answer` (ignore spaces and thousands separators; accept `unit` suffix) |
| `formula` | types a formula in N (e.g. `N(N+1)/2`) | evaluate both at N = 1 … 30 with `mathExpr` (and other `variables`): equal at every N → correct, so `(N^2+N)/2` is accepted too. Implicit multiplication allowed (`2N`, `N(N+1)`). A parse error is shown as "I can't read this formula: …", not as wrong |
| `output` | types what the code prints | compare line by line after trimming spaces at line ends; after any attempt, "Run it" plays the code with the playground trace (`args`) |
| `code` | writes a function in the editor | the judge (below) |
| `think` | writes an answer for themself (optional) | not graded: "Show model answer", then self-check buttons "I had it" / "I missed something" (counts as solved / wrong) |

A question is **solved** the first time it is answered correctly (for `think`: "I had it").
Wrong attempts are counted. For `mcq`, after a wrong pick the student may try again.

## Code questions: editor and judge

The editor is the playground's editor (same interpreter, same versions). It starts with `starter`;
"Reset to starter" restores it; the draft is saved per question.

- **Run** (with sample input): runs the first test, shows Output / Iterations / Trace like the
  playground.
- **Submit** runs the judge in the Web Worker:
  1. **Compile**: syntax errors → verdict **Compile error** with line and column.
  2. **Tests**: every entry in `tests` (expected values are in the file), then `randomTests`
     (default 30) random inputs inside `constraints` (arrays from `inputs` generators, sizes up to
     1,000 so they run fast), compared with the `reference` solution's answer.
     First mismatch → **Wrong answer** with the input, expected and actual output.
     An int overflow warning during a failing test is shown next to it ("Your sum overflowed int on
     line 4: see Class 6, constraints").
  3. **Runtime**: out-of-range index, unset element, division by zero, recursion limit → **Runtime
     error** with the playground's message.
  4. **Time**: the Complexity analyzer (docs/COMPLEXITY.md) gives the student's time complexity.
     Using the Class 6 rule (10⁸ iterations per second, 1 second), estimate the iterations at the
     **largest** constraint (e.g. N = 10⁹ for O(N) → 10⁹ ≈ 10 sec). Over 2×10⁸ → **Time Limit
     Exceeded** ("Correct answers, but at N = 10⁹ your O(N) code needs about 10 sec. Target: O(√N).
     See Class 1, Count Factors Optimization"). If the analyzer can't determine the complexity, it
     measures the counted steps at growing N and extrapolates; if that is inconclusive too, the
     verdict is Accepted with the note "Couldn't check speed".
  5. All good → **Accepted ✓**, with the comparison card: "Your code: O(√N) · O(1). Target: O(√N) ·
     O(1)". Accepted but slower than `target` (and not TLE) → **Accepted, can be faster** with the
     target shown.
- The judge never runs a test longer than 3 s (worker timeout → "Stopped: probably an infinite loop").
- `requires?`: the interpreter version needed (`v1`, the default, `v2-arrays`, …). If the app's interpreter does
  not support it yet, the question shows "Coding for this question comes soon" and still offers the
  hints and solution.

## File format: `src/practice/class-NN.json`

One file per lesson (same id as the lesson). Validated by `npm run check:practice`.

```json
{
  "schemaVersion": 1,
  "lesson": "class-01",
  "label": "Extra",
  "note": "Practice written for this app, not from the class notes. …",
  "questions": [ Question, … ]
}
```

Question:

| Field | Type | Meaning |
|---|---|---|
| `id` | string, unique across all practice files | e.g. `c01-q6` |
| `title` | string | short name |
| `level` | `"easy" \| "medium" \| "hard" \| "thinking"` | |
| `kind` | `"mcq" \| "numeric" \| "formula" \| "output" \| "code" \| "think"` | |
| `prompt` | string (Markdown subset) | the question |
| `topics` | `{ lesson: string, step: string }[]` (at least 1) | the steps this question is based on, in study order. May point to other lessons too |
| `skills` | string[] | tags for filters and weak topics (`factors`, `log`, `nested-loops`, `big-o`, `space`, `tle`, `constraints`, …) |
| `hints` | string[] | 0–3 hints, revealed one at a time |
| `solution` | string[] | the explanation, paragraph by paragraph |
| `options`, `correct` | string[], number | `mcq` only |
| `answer` | number (numeric), string (formula: a math expression; output: the exact printed text with `\n`) | |
| `unit?` | string | numeric only, e.g. "%" or "B" |
| `variables?` | string[] | formula only (default `["N"]`) |
| `code?` | string | output: the code to read |
| `args?` | object | output: arguments for "Run it" |
| `code` | object | code questions, below |
| `reviewFlag?` | string | question for the mentor (Review mode) |

`code` (for kind `code`): `{ entry, params: { name, type }[], returns, starter, reference, tests:
{ args, expect }[], constraints: { [param]: [min, max] }, target: { time, space }, inputs?:
{ [param]: string[] } (array/key generators, as in COMPLEXITY.md, plus "max": every value at its
maximum), requires?: "v1" | "v2-arrays" | … (default "v1"), randomTests?: number }`.

Validation (`check:practice`):
- ids unique; every `topics` entry names an existing lesson and step;
- `mcq`: `correct` is a valid index; `formula`: `answer` parses; `output`: running `code` with `args`
  in the interpreter prints exactly `answer`;
- `code`: the `reference` passes all its `tests` in the interpreter; the `starter` compiles; the
  analyzer gives the `reference` exactly the `target` time complexity (so TLE verdicts are right);
- a lesson with practice questions must exist.

## Progress, review and notes

localStorage key `dsa-notebook:practice:v1` (try/catch, versioned like My Notes):
`{ [questionId]: { status: "new" | "solved" | "wrong", attempts, hintsUsed, lastAt, draft?,
review?: { due, interval } } , streak: { days: string[] } }`.
- A wrong answer schedules a review: due tomorrow, then 3, 7, 14, 30 days after each later correct
  answer (same intervals as My Notes). "Review mistakes" lists questions that are due.
- Bookmarks and notes use the My Notes store (`practice/{id}` keys), so they show up in My Notes
  and in its export/import. Export also includes practice progress.
- Nothing is sent to a server.

## Notebook AI hints (optional AI)

"Ask Notebook AI for a hint" sends the question (prompt, topics' step titles) and, for code questions,
the student's code and last verdict to `/api/ask` with mode `hint`. The server's system prompt adds:
"Give one hint that moves the student one step forward. Never give the full solution or full code.
Point to the lesson step that helps (by its title)." Limited to 3 AI hints per question per day
(shown as "2 of 3 left"). If the AI is unavailable, the button shows the next written hint instead.

## Accessibility and layout

Keyboard: 1–4 choose MCQ options, Enter submits, ← → previous/next question. Results are announced
with `aria-live`. The editor and the "Based on" drawer work at 375px (drawer becomes a full-screen
sheet). Reduced motion: no confetti/celebration animation, just the ✓.
