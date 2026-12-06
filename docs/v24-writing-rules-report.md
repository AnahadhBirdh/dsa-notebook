# Phase 103: the writing rules on Classes 0–6.5

The **[checked]** rules of `docs/AUTHORING_V2_4.md` now run in `npm run check:lessons` (schema +
content check), and `npm test` runs `check:v24` as well.

| Rule | Where it is checked | Result on Classes 0–6.5 |
|---|---|---|
| `notes` present unless `extraOnly` | schema | pass |
| `intro` ≤ 120 characters | content check | pass |
| `answer` items ≤ 220 characters | content check | pass |
| every `answer` item starts with a short lead (< 40 characters) ending in `:` or `→` | content check | pass (Phase 98 fixed the 30 that had none) |
| an `answer` only on a step with a Guess first (`predict`) | content check | pass |
| `extra` items ≤ 220 characters; `kind` is picture / remember / watch / cpp / extra | content check + schema | pass |
| diagram `key`: 1–3 lines, ≤ 60 characters each | schema | pass (no lesson uses it yet; defaults apply) |
| every animated frame has a narration | existing narration and code-run tests | pass |
| no app comments in `notes` | content check (new) | pass after the move below |

## App comments moved from `notes` to `source.note`

These lines were the app talking about the notes, not the mentor's words. They now live in
`source.note`, and the step panel shows them in plain text under the notes card, exactly as before.
The mentor's own lines did not change.

| Step | Line moved |
|---|---|
| Class 4 hw1, hw2, hw3, hw4, hw5 | (The i-table and "# Outer loop / # Inner loop / # Total" are left blank in the notes.) |
| Class 5 max4 | (The number of iterations is not written in the notes.) |
| Class 6 trick | (The i-table and "# Outer loop / # Inner loop / # Total" are left blank in the notes.) |

## Anything Phase 98 did not already fix

Nothing. After Phase 98's reviewed changes and the move above, every rule passes on every class.
No other content was changed in this phase.

## Not done in this run

- **Deploy.** The plan deploys at the end of Phase 103, but the Phase 98 content changes
  (`docs/content-v2-4-diff.md`) have not been reviewed yet, and deploying needs your go-ahead.
  Everything is committed and pushed to GitHub; say "deploy" and it goes live.
