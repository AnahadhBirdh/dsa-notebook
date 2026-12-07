# Registry v4 — real problem links

Paste this into Claude Code:

```
I replaced src/data/practice-registry.json with v4 (schemaVersion 3). Same data as before
(110 classes, 528 problems, two batches), but every problem now has a real `url` field
taken from the Batch 25B sheet's hyperlinks (GFG, LeetCode, InterviewBit, etc.).

1. Add `url?: string` to the PracticeProblem type.
2. On the Problem sheet page, make each problem name a link to `url`:
   target="_blank" rel="noopener noreferrer", with a small ↗ icon after the name.
   If url is missing, show the name as plain text (no broken link).
3. The platform chip can also open the same url.
4. Keep the Done ✓ toggle working (clicking the link must not toggle Done).
5. Run build, lint, test. Check at 375px width that long names still wrap.
6. Commit "feat: clickable problem links from Batch 25B sheet", push, wait for Vercel Ready,
   then open 3 random links (one GFG, one LeetCode, one InterviewBit) to confirm they work.
```
