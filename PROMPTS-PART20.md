# Build plan, part 20: Learn mode (pilot)

The app becomes beginner-friendly: every animation talks through a **dialog bubble** that points at
what is changing; key steps get a **concept scene** (a real "what happens inside" animation) with
**checkpoint questions**; and every concept gets a **theory page** to read, built on the notes.

Pilot content: Class 3 (iterations) and Class 6 (TLE, O(1), constraints, space): 14 scenes,
85 beats, 5 theory pages. If you like it, every class from 7 on is written this way, and Classes
0–6.5 get their learn layer afterwards.

Can be built right after Part 19 (or before it; it does not depend on 16–19).

Unzip this kit into `dsa-notebook`, replacing files:
- `docs/LEARN_MODE.md` (new): the full spec. Read it first
- `docs/LESSON_FORMAT.md`: `tle-check` verdict band now matches the scenes (TLE above 10⁸, might
  fail or pass 5×10⁷ … 10⁸); a pointer to LEARN_MODE.md
- `learn/class-03.json`, `learn/class-06.json`: the learn layer (move in Phase 76)
- `concepts/*.md`: 5 theory pages (move in Phase 76)
- `tests/scene-golden.json`: the state and filled-in text after every beat of every pilot scene,
  from our reference script. Your state machines must match it exactly
- `PROMPTS-PART20.md` (this file)

Commit: `git add -A && git commit -m "Spec + pilot content for Learn mode"`

---

## Phase 71: the dialog bubble everywhere

```
Read docs/LEARN_MODE.md "The dialog bubble". Build <Bubble> and make it the narration of EVERY
animated diagram type (it replaces the narration box). Most important rule: the bubble NEVER
overlaps the picture. It lives in its own lane (right of the picture at >= 900px, a strip under it
below that) and points at its anchor with a dashed pointer line ending in a dot; it slides to line
up with the anchor. Anchors per type from the table, the who label, the purple outline, the slide
(instant with reduced motion), aria-live on the bubble text. Frames without an anchor: bubble in
the lane, no line. The code panel stays beside the diagram (Part 10 rule).
Tests: (1) every frame of every diagram in every lesson resolves its anchor to a real element;
(2) at 1280px, 1024px, 768px and 375px, for every frame of Class 3 step it-6, Class 4 step 5 and
Class 6 steps sc-maxarr and tle-try: the bubble's bounding box does not intersect the diagram's
bounding box at all, and the pointer line's end dot is on the anchor; (3) the existing "no silent
frames" and sync tests still pass.
Run build, lint, test.
```

---

## Phase 72: the scene engine (no drawing yet)

```
Read docs/LEARN_MODE.md "Scenes", "Number format for scenes" and "Validation".
1. src/lib/formatSceneNumber.ts exactly as specified (BigInt-safe).
2. src/scenes/<kind>/machine.ts for the five kinds: params + beats → one state per beat, pure
   TypeScript, BigInt for sums. Placeholder filling for say.
3. npm run check:learn with every rule in "Validation", and a golden test: for each entry of
   tests/scene-golden.json run the state machine and compare the state after each beat and the
   filled-in say text. 0 differences allowed. (Copy learn/*.json into src/learn/ temporarily for
   this test, or read them from the kit folder.)
Show me the golden summary line ("14 scenes, 85 beats, 0 differences").
Run build, lint, test.
```

---

## Phase 73: drawing the scenes, Learn / Revise, See it / Notes view

```
Read docs/LEARN_MODE.md "How it looks" and each scene kind's description. Build the five scene
components (they only draw the state machine's states; all motion on the shared animation clock;
reduced motion = jump to each beat's end state). Scenes use the <Bubble> with each beat's at/who.
Add: the Learn / Revise switch in the header (localStorage dsa-notebook:mode:v1, default Learn),
the See it · Notes view control above the diagram (only when the step has a scene; one shared
control bar), and machine's tryIt controls. Add every pilot scene to #/dev/diagrams.
Keep the Part 10 layout rule: the code panel stays beside the picture in both views.
Check at 1280px and 375px with Playwright screenshots of: class-03 cmp-4 beats 2 and 7, class-06
tle-rule beat 3, con-try beat 4 (the odometer at −1,294,967,296), sc-2 beat 5. Show me the five
screenshots.
Run build, lint, test.
```

---

## Phase 74: checkpoints

```
Read docs/LEARN_MODE.md "Checkpoints". A beat with checkpoint stops playback and turns the bubble
into the question with option buttons. Right → "Right! {why}" and continue. Wrong → "Not quite.
{why}" with "Watch that part again" (jump to replayFrom, play to the checkpoint) and "Continue".
Remember answers per step (localStorage, try/catch). Revise mode shows the answer in the bubble
directly. Keyboard: options are buttons in tab order; Enter answers. Never block the code panel,
the step list or the theory link.
e2e: class-06 tle-assume: answer the checkpoint wrong, press "Watch that part again", check that
beat 2 plays again and the question comes back; then answer right and reach beat 5.
Run build, lint, test.
```

---

## Phase 75: theory pages

```
Read docs/LEARN_MODE.md "Theory pages". Build:
- the Markdown renderer with the directives (::notes, ::scene, ::playground, :::check, :::note,
  run code blocks with <!-- expect: … -->), no raw HTML from files;
- routes #/concept/<id> (table of contents from the ## headings, reading time, "Used in" list,
  "← Back to Class N, step M" when opened from a step, scroll restored on back) and #/concepts
  (index grouped by class, search over titles and headings);
- the "📖 Read the theory: {title} ({n} min)" card under the step title (Learn mode) / a chip at
  the bottom (Revise mode), one per concept of the step;
- npm run check:concepts: front matter, sections in order, references exist, every run block
  prints its expect (with the playground interpreter), every check has a valid answer.
Notes blocks must show the lesson's notes lines exactly (taken from the lesson file at build time,
not copied), with the "Class 6 · page 3 ↗" link. Notes only mode hides theory pages' added text
but still shows the notes blocks.
Run build, lint, test.
```

---

## Phase 76: add the pilot content

1. Move `learn/class-03.json` and `learn/class-06.json` to `src/learn/`, and `concepts/*.md` to
   `src/concepts/`.
2. Paste:

```
I added src/learn/class-03.json, src/learn/class-06.json and five pages in src/concepts/. Also
make one text change in src/lessons/class-06.json, step "tle-try", first extra line: replace it
with: Uses the notes' rule (10⁸ iterations per second, 1 second limit). Verdicts: under 5×10⁷
iterations works, 5×10⁷ … 10⁸ might fail or pass, over 10⁸ TLE (the "≈ 10⁸" band is our choice;
the scenes in Learn mode use the same rule).
Update tle-check to that band (docs/LESSON_FORMAT.md) and its test.
Run check:learn, check:concepts, the golden test and all suites; fix problems in the APP (tell me
if you think a content file is wrong). Make sure every pilot step opens on See it in Learn mode and
on Notes view in Revise mode, every concept page renders with its scenes and checks, and the five
run blocks print their expected output. Run build, lint, test, then deploy.
```

**Check yourself** (in the deployed app)
- Any old lesson (say Class 4, step 5): the narration is now a bubble next to the loop variable
  that changed, not a box under the picture.
- Class 3, step "Compare iterations instead": See it shows the loop machine; the token walks 1 → 6,
  the counter ends at 5, the checkpoint asks about a faster computer.
- Class 6, step "10⁸ iterations per second": the clock runs one second to 10⁹ ticks and 10⁸
  iterations; answer the checkpoint wrong and watch it replay; the Try it picker shows O(N²) with
  N = 10⁵ as TLE (100 s).
- Class 6, "Try it: what if s stays int?": the odometer shows −1,294,967,296 after the third 10⁹.
- Class 6, "Space of maxarr": ar and N fill red (input), max red (output), only i blue: 4 B, O(1).
- Read the theory → "Instructions, the 10⁸ rule and TLE": the mentor's lines appear in notes style
  with page links; the scenes play inside the page; the code example prints 1000000.
- Revise mode: steps open on Notes view; checkpoints show their answers.

Send me screenshots of anything that looks wrong or is hard to follow: this is a pilot, and the
format for every later class depends on how well it works for you.
