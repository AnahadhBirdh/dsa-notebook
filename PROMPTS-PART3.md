# Build plan, part 3: Class 2 (Fire at Petrol Bunk + course plan)

Same routine: one prompt → wait → "Check yourself" → commit.

## Before you start (you do this, no prompt)

Unzip this kit into your `dsa-notebook` folder, replacing the old files:
- `docs/LESSON_FORMAT.md`: adds `datasets`, and 2 new diagram types: `graph-fire` and `syllabus`
- `PROMPTS-PART3.md` (this file)
- `later/class-02.json`: stays in `later/` until Phase 14

Commit: `git add -A && git commit -m "Spec for Class 2"`

---

## Phase 12: the petrol bunk fire (`graph-fire`)

```
Read docs/LESSON_FORMAT.md again: it adds lesson "datasets" and two diagram types, graph-fire and
syllabus.
1. Update src/types/lesson.ts and src/lib/lessonSchema.ts for datasets, graph-fire and syllabus,
   including the new validation rules (connected graph, ids, dataset references).
2. In src/lib/graph.ts write pure functions: dijkstra(nodes, edges, source) returning final times,
   blast order, and each node's history of times (every improvement, in order), plus fireFrames()
   (events for "fire" mode) and stepFrames() (for "steps" mode). Add vitest tests with the three
   example graphs in docs/LESSON_FORMAT.md (copy nodes and edges from later/class-02.json) checking
   the times and histories listed there.
3. Build the graph-fire component on the shared animation engine with all three modes ("fire",
   "steps", "distances") and every option (legend, table, focusNode, labels, labelPrefix,
   sourceLabel, interactiveSource). Fire must visibly travel along the double-line pipes at a
   speed proportional to 1 km/min (scale the clock so the whole lesson example plays in 6-10
   seconds), with a running "t = …" clock. Struck-through times look like the notes: old value
   crossed in red, new value next to it.
4. Add samples to #/dev/diagrams using Example 2 (fire, focusNode b3) and Example 3 (all modes).
Run build, lint, test. Explain how the fire animation decides where each flame is at time t.
```

**Check yourself** (on `#/dev/diagrams`)
- Example 3, fire mode: b4 blasts at 5, b2 at 7, b3 at 15, b6 at 25, b5 at 30.
- While the fire is on the way, b5 shows 45, then ~~45~~ 37, then ~~37~~ 30.
- Steps mode: each Next press blasts exactly one bunk (the one with the least time).
- Example 2 with focusNode b3: two fires race to b3; the one arriving at 35 "wins" over 40.
- `npm test` passes.

---

## Phase 13: the course plan explorer (`syllabus`)

```
Build the syllabus component exactly as in docs/LESSON_FORMAT.md: module cards that open to show
numbered classes with subtopic chips, [Master Class] as a star badge, search with highlighted
matches, focusModule (open + scroll), lessonLinks as "In this app →" chips, source pages in
Review mode. It reads its data from lesson.datasets via the diagram's "dataset" name: pass the
lesson's datasets into DiagramRenderer for this. It must stay fast with ~100 classes and work well
on a phone (cards full width, chips wrap). Add a sample to #/dev/diagrams using the "syllabus"
dataset from later/class-02.json. Explain how the search filter works.
```

**Check yourself**
- Search "binary" → shows the Searching classes with "Binary" highlighted.
- Opening "Advance Topics" shows 33 classes; nothing overflows on a phone.

---

## Phase 14: add Class 2

1. Move `later/class-02.json` into `src/lessons/` (delete the empty `later/` folder).
2. Paste:

```
I added src/lessons/class-02.json. Run npm run check:lessons and fix any problem in the APP (not in
the lesson file; if you think the lesson file is wrong, tell me what and why instead of changing
it). Make sure: the home page lists Classes 0, 1, 2; all 24 steps of Class 2 render with no
placeholder; step 9 ("Try it") is hidden in Notes only mode; module steps 11-24 open the right
module; the "In this app" chips link to Class 1 and Class 2. Run build, lint, test.
```

**Check yourself** (open the Class 2 PDF next to the app)
- Steps 3, 4, 6: the bunk times in the table match pages 2-3.
- Step 7 (Steps) and step 8 (Dijkstra: P1…P6 with d: values) match page 3.
- Steps 11-24: spot-check 3 modules against pages 5-18.
- `#/lesson/class-02/1?review=1` shows the 2 review flags (steps 1 and 10).

Commit, push, wait for Vercel to show **Ready**, then send me the link.
