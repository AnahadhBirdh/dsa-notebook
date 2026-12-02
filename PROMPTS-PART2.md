# Build plan, part 2: animated diagrams + Class 1

Same routine as part 1: one prompt at a time → wait → "Check yourself" in the browser → commit.

## Before you start (you do this, no prompt)

Unzip the update kit into your `dsa-notebook` folder and let it **replace** the old files:
- `CLAUDE.md` (adds an "Animated diagrams" section)
- `docs/LESSON_FORMAT.md` (adds animation rules, 9 new diagram types, `extraOnly` steps)
- `PROMPTS-PART2.md` (this file)
- `later/class-01.json`: leave it in `later/` for now. It moves to `src/lessons/` at Phase 11;
  before that, the new diagram types don't exist yet.

Commit: `git add -A && git commit -m "Update spec for animated diagrams"`

---

## Phase 8: Animation engine + first 3 animated types

```
Read CLAUDE.md and docs/LESSON_FORMAT.md again: both have changed (new "Animated diagrams" section,
"Animation" rules, new diagram types, extraOnly steps, code display).

1. Update src/types/lesson.ts and src/lib/lessonSchema.ts for EVERYTHING new in
   docs/LESSON_FORMAT.md (all new diagram types, animation, extraOnly, the new validation rules), so
   the schema is complete now even for types we build later. Diagram types without a component yet
   keep the visible placeholder.
2. Build the shared animation engine: a useFrames(frameCount, animation) hook and an
   AnimationControls bar exactly as in the "Animation" section (restart, prev, play/pause, next,
   frame counter, speed 0.5x/1x/2x, autoplay once, reduced motion, stop on leaving the step,
   aria-live captions).
3. Step panel additions: show step.code with line numbers and syntax colouring (no heavy library;
   a small tokenizer for C++ keywords, numbers, comments is enough), with a prop for the highlighted
   line. Render "^digits" and "^(...)" in notes/extra text as superscript for display only (do not
   change the text). extraOnly steps: whole step labelled "Extra — not from class notes", hidden in
   Notes only mode (and skipped by Next/Back in that mode).
4. Build three diagram components on the engine: derivation, trace-table, card-sort (including the
   interactive mode: tap to number, Check, Reset), exactly as specified.
5. Add a dev-only page at #/dev/diagrams that shows every diagram type with sample props, so we can
   test diagrams without a lesson.
Run build, lint and check:lessons (class-00 must still pass). Explain how useFrames works.
```

**Check yourself** (on `#/dev/diagrams`)
- Derivation lines appear one by one; highlights look like a highlighter pen.
- Trace-table: a "false" row marks the right cell red; an "error" row shows ✗, then the green fix.
- Card-sort: in interactive mode, tap all cards, press Check → ✓/✗ per position. The sorted version
  shows cards travelling into place (not just fading).
- Turn on "reduce motion" in your OS → no autoplay, last frame shown.
- Class 0 still works exactly as before.

---

## Phase 9: grouping, stack, time-compare

```
Build the grouping, stack and time-compare diagram components on the shared animation engine,
exactly as in docs/LESSON_FORMAT.md. Add sample props for each to #/dev/diagrams:
- grouping: a house with 6 rooms in 2 columns (CB1: Toys, Kitchen: Spices, CB2: Toys2, Dining:
  Plates, Hall: Sanitizer, MB: "[box] under this"), once from the pile and once with startGrouped
  and a 3-row legend.
- stack: frames 1-2-3 with 5 and 4 waiting, push 4, push 5 (extra), pop 5 (extra).
- time-compare: 10 sec vs 10^10 sec (317 years) with a ladder "1st → 2nd → … → 6th/7th".
Plates must look like the notes' drawing (ellipses with a number). The log-scale axis must have
marks at 1 sec, 1 min, 1 hour, 1 day, 1 year, 100 years. Explain how you computed the log-scale bar
widths.
```

**Check yourself**
- Items visibly fly from the pile into their rooms, one room at a time.
- Push drops a plate onto the top; pop lifts the top plate out. Extra frames show an "Extra" chip.
- The 317-years bar is far longer than the 10-sec bar, and both fit on screen (also on a phone).

---

## Phase 10: computed diagrams (factor-scan, factor-pairs, algo-race)

```
Build factor-scan, factor-pairs and algo-race exactly as in docs/LESSON_FORMAT.md.
1. Put the maths in pure functions in src/lib/factors.ts (list factors, brute-force frames,
   pairs frames with c and iteration count). Add vitest and unit tests that check, at least:
   factors(24) = 1,2,3,4,6,8,12,24; factors(10) = 1,2,5,10;
   brute(24) returns c=8 after 24 iterations; pairs(15) returns c=4 after 3 iterations;
   pairs(16) returns c=5 after 4 iterations; pairs(36) returns c=9 after 6 iterations;
   pairs(49) returns c=3. Add "npm test" and make it pass.
2. factor-scan: the number strip, moving pointer i, n % i readout, counter c, iteration counter,
   highlightEnds, pairs mode with arcs and faded cells above √n, and codeSync: the step's code
   panel highlights the matching line on every frame.
3. factor-pairs: arcs view and table view (green block, red rows, joining lines in the last frame),
   focus.
4. algo-race: number input + 10^k slider; live side-by-side strips for small N; numbers + log bars
   for 10^k; both results must agree.
Add samples to #/dev/diagrams. Explain how codeSync knows which line to highlight.
```

**Check yourself**
- `npm test` passes.
- factor-scan for 24 lights 1 2 3 4 6 8 12 24 and ends at c = 8, iterations 24.
- Pairs mode for 36 stops after i = 6 with c = 9; at 6 it says "i == N/i, c += 1".
- With codeSync, the highlighted code line moves with the pointer.

---

## Phase 11: add Class 1

1. Move `later/class-01.json` into `src/lessons/` (then delete the empty `later/` folder).
2. Paste:

```
I added src/lessons/class-01.json. Run npm run check:lessons and fix any problem in the APP (not in
the lesson file; if you think the lesson file is wrong, tell me what and why instead of changing it).
Then make sure: the home page lists Class 0 and Class 1; every step of Class 1 renders with no
placeholder; the code panel appears on the two CODE steps; Notes only mode hides extras and skips
the "Try it" step; Review mode shows the 3 review flags of Class 1. Run build, lint, test.
```

**Check yourself** (open the PDF of Class 1 next to the app)
- Step texts match pages 1–6; the dry-run tables match the notes row by row.
- `#/lesson/class-01/1?review=1` shows the review flags (steps 4, 7, 14).
- On your phone: the house, the stack, the code steps and the race all fit.

Commit, push → Vercel redeploys. Send me the link and I'll review Class 1 like I did Class 0.
